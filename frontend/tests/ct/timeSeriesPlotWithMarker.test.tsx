import { expect, test } from "@playwright/experimental-ct-react";
import type { Page } from "@playwright/test";

import { TimeSeriesPlotWithMarkerHarness } from "./support/TimeSeriesPlotWithMarkerHarness";

/**
 * Component tests for TimeSeriesPlotWithMarker against a real Plotly plot: the overlay is fed by
 * react-plotly's onInitialized/onPurge/onAfterPlot/onRelayouting props and reads Plotly's private
 * axis geometry, which unit tests cannot cover.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_UTC_MS = Date.UTC(2020, 0, 11);
const ACTIVE_LABEL = "2020-01-11";
const HOVER_UTC_MS = Date.UTC(2020, 0, 26);
const HOVER_LABEL = "2020-01-26";
const ALIGNMENT_TOLERANCE_PX = 2;

const OVERLAY = ".pointer-events-none.absolute.inset-0";
const MARKER_LINE = {
    active: `${OVERLAY} > div[style*="2px dotted black"]`,
    hover: `${OVERLAY} > div[style*="1px dotted"]`,
};

type MarkerKind = keyof typeof MARKER_LINE;
type PlotGeometry = {
    left: number;
    width: number;
    top: number;
    height: number;
    rangeStartUtcMs: number;
    rangeEndUtcMs: number;
};

/**
 * Reads the plot area and x range from public state only (the drag layer rect and gd.layout), so the
 * expectation is independent of the private Plotly fields the overlay uses.
 */
function readPlotGeometry(page: Page): Promise<PlotGeometry> {
    return page.evaluate(() => {
        const gd = document.querySelector(".js-plotly-plot") as
            | (HTMLElement & { layout: { xaxis: { range: (string | number)[] } } })
            | null;
        const dragRect = gd?.querySelector(".nsewdrag")?.getBoundingClientRect();
        if (!gd || !dragRect) {
            throw new Error("Plot is not rendered");
        }

        function toUtcMs(value: string | number): number {
            if (typeof value === "number") return value;
            const [date, time = "00:00:00"] = value.split(" ");
            return Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
        }

        const [start, end] = gd.layout.xaxis.range;
        return {
            left: dragRect.left,
            width: dragRect.width,
            top: dragRect.top,
            height: dragRect.height,
            rangeStartUtcMs: toUtcMs(start),
            rangeEndUtcMs: toUtcMs(end),
        };
    });
}

async function markerLineCenterX(page: Page, kind: MarkerKind): Promise<number> {
    const box = await page.locator(MARKER_LINE[kind]).first().boundingBox();
    return box ? box.x + box.width / 2 : Number.NaN;
}

async function expectMarkerAligned(page: Page, kind: MarkerKind, timestampUtcMs: number): Promise<void> {
    await expect
        .poll(async () => {
            const g = await readPlotGeometry(page);
            const expectedX =
                g.left + ((timestampUtcMs - g.rangeStartUtcMs) / (g.rangeEndUtcMs - g.rangeStartUtcMs)) * g.width;
            return Math.abs((await markerLineCenterX(page, kind)) - expectedX);
        })
        .toBeLessThan(ALIGNMENT_TOLERANCE_PX);
}

const afterPlotCount = (page: Page): Promise<number> =>
    page.evaluate(() => (window as unknown as { __webvizAfterPlotCount?: number }).__webvizAfterPlotCount ?? 0);

/** Waits until no further plotly_afterplot arrives, then returns the settled count */
async function settledAfterPlotCount(page: Page): Promise<number> {
    let previous = -1;
    await expect
        .poll(
            async () => {
                const current = await afterPlotCount(page);
                const isSettled = current === previous;
                previous = current;
                return isSettled;
            },
            { intervals: [150] },
        )
        .toBe(true);
    return previous;
}

const publishHover = (page: Page, timestampUtcMs: number | null): Promise<void> =>
    page.evaluate(
        (ts) => (window as unknown as { __publishHover: (v: number | null) => void }).__publishHover(ts),
        timestampUtcMs,
    );

test.describe("TimeSeriesPlotWithMarker", () => {
    test.slow(); // plotly bundle and repeated react()/purge cycles are heavy

    test("markers stay aligned with the time axis after zoom and pan", async ({ mount, page }) => {
        await mount(<TimeSeriesPlotWithMarkerHarness activeTimestampUtcMs={ACTIVE_UTC_MS} />);
        await expect(page.locator(OVERLAY).getByText(ACTIVE_LABEL, { exact: true })).toBeVisible();
        await publishHover(page, HOVER_UTC_MS);
        await expect(page.locator(OVERLAY).getByText(HOVER_LABEL, { exact: true })).toBeVisible();

        await expectMarkerAligned(page, "active", ACTIVE_UTC_MS);
        await expectMarkerAligned(page, "hover", HOVER_UTC_MS);

        // Zoom with the wheel, anchored on the active marker so both markers stay in view
        const beforeZoom = await readPlotGeometry(page);
        await page.mouse.move(await markerLineCenterX(page, "active"), beforeZoom.top + beforeZoom.height / 2);
        for (let i = 0; i < 3; i++) {
            await page.mouse.wheel(0, -100);
        }
        await expect
            .poll(async () => {
                const g = await readPlotGeometry(page);
                return (g.rangeEndUtcMs - g.rangeStartUtcMs) / (beforeZoom.rangeEndUtcMs - beforeZoom.rangeStartUtcMs);
            })
            .toBeLessThan(0.8);
        await expectMarkerAligned(page, "active", ACTIVE_UTC_MS);
        await expectMarkerAligned(page, "hover", HOVER_UTC_MS);

        // Pan by dragging the plot area
        const beforePan = await readPlotGeometry(page);
        const centerX = beforePan.left + beforePan.width / 2;
        const centerY = beforePan.top + beforePan.height / 2;
        await page.mouse.move(centerX, centerY);
        await page.mouse.down();
        await page.mouse.move(centerX + 30, centerY, { steps: 5 });
        await page.mouse.move(centerX + 60, centerY, { steps: 5 });
        await page.mouse.up();
        await expect
            .poll(async () => (await readPlotGeometry(page)).rangeStartUtcMs)
            .toBeLessThan(beforePan.rangeStartUtcMs);
        await expectMarkerAligned(page, "active", ACTIVE_UTC_MS);
        await expectMarkerAligned(page, "hover", HOVER_UTC_MS);
    });

    test("hover updates move the marker without redrawing the plot", async ({ mount, page }) => {
        const cmp = await mount(<TimeSeriesPlotWithMarkerHarness activeTimestampUtcMs={ACTIVE_UTC_MS} />);
        await expect(page.locator(OVERLAY).getByText(ACTIVE_LABEL, { exact: true })).toBeVisible();

        // Control: a real data update does bump the counter, so an unchanged count below is meaningful
        const beforeBump = await settledAfterPlotCount(page);
        await cmp.getByTestId("bump").click();
        await expect(cmp.getByTestId("seed")).toHaveText("1");
        await expect.poll(() => afterPlotCount(page)).toBeGreaterThan(beforeBump);
        const baseline = await settledAfterPlotCount(page);

        for (let day = 2; day <= 21; day++) {
            await publishHover(page, Date.UTC(2020, 0, day));
        }
        await expect(page.locator(OVERLAY).getByText("2020-01-21", { exact: true })).toBeVisible();
        await expectMarkerAligned(page, "hover", Date.UTC(2020, 0, 21));

        expect(await settledAfterPlotCount(page)).toBe(baseline);
    });

    test("unmounting and remounting detaches and re-attaches the overlay without console errors", async ({
        mount,
        page,
    }) => {
        const errors: string[] = [];
        page.on("console", (message) => {
            if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
        });
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

        const cmp = await mount(<TimeSeriesPlotWithMarkerHarness activeTimestampUtcMs={ACTIVE_UTC_MS} />);
        await expect(page.locator(OVERLAY).getByText(ACTIVE_LABEL, { exact: true })).toBeVisible();

        for (let i = 0; i < 3; i++) {
            await cmp.getByTestId("toggle-mounted").click(); // unmount: react-plotly purges the plot
            await expect(page.locator(".js-plotly-plot")).toHaveCount(0);
            await expect(page.locator(OVERLAY)).toHaveCount(0);
            await publishHover(page, HOVER_UTC_MS + i * DAY_MS); // nobody listens now

            await cmp.getByTestId("toggle-mounted").click(); // remount: a new graph div is handed to the overlay
            await expect(page.locator(OVERLAY).getByText(ACTIVE_LABEL, { exact: true })).toBeVisible();
            await expectMarkerAligned(page, "active", ACTIVE_UTC_MS);
        }

        expect(errors).toEqual([]);
    });
});
