import { expect, test } from "@playwright/experimental-ct-react";
import type { Page } from "@playwright/test";

import { ElementBoundingRectHarness } from "./support/ElementBoundingRectHarness";

test.use({ viewport: { width: 800, height: 600 } });

// The component-test page is already loaded, so patch it directly instead of with an init script
function countIntersectionObservers(page: Page): Promise<void> {
    return page.evaluate(function patchIntersectionObserver() {
        const OriginalIntersectionObserver = window.IntersectionObserver;
        const counter = { count: 0 };
        (window as unknown as { __intersectionObserverCounter: typeof counter }).__intersectionObserverCounter =
            counter;
        window.IntersectionObserver = class extends OriginalIntersectionObserver {
            constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
                super(callback, options);
                counter.count++;
            }
        };
    });
}

function readIntersectionObserverCount(page: Page): Promise<number> {
    return page.evaluate(
        () =>
            (window as unknown as { __intersectionObserverCounter: { count: number } }).__intersectionObserverCounter
                .count,
    );
}

test.describe("useElementBoundingRect", () => {
    test("does not keep recreating its IntersectionObserver while nothing changes", async ({ mount, page }) => {
        await countIntersectionObservers(page);

        await mount(<ElementBoundingRectHarness />);

        await page.waitForTimeout(300);
        const countAfterMount = await readIntersectionObserverCount(page);
        await page.waitForTimeout(500);

        expect(await readIntersectionObserverCount(page)).toBe(countAfterMount);
    });

    test("picks up a move caused by a sibling", async ({ mount }) => {
        const cmp = await mount(<ElementBoundingRectHarness />);
        const initialY = Number(await cmp.getByTestId("rect-y").textContent());

        await cmp.getByTestId("move").click();

        await expect(cmp.getByTestId("rect-y")).toHaveText(String(initialY + 50));
    });

    // The 100px element starts 350px into the 400px clipping container, so 50px are visible. Moving it up by 50px makes
    // it fully visible, but its overlap with the previously observed rect (inside the clip) stays 50px, so the
    // intersection ratio does not change and no observer reports the move.
    const PARTLY_CLIPPED = { initialSpacerHeightPx: 350, moveByPx: -50 };

    test("picks up a sibling move of a partly clipped element that keeps its visible ratio", async ({ mount }) => {
        const cmp = await mount(<ElementBoundingRectHarness {...PARTLY_CLIPPED} />);
        const rectY = cmp.getByTestId("rect-y");
        await expect(rectY).not.toHaveText("0");
        const initialY = Number(await rectY.textContent());

        await cmp.getByTestId("move").click();

        await expect(rectY).toHaveText(String(initialY - 50));
    });

    test("checks a partly clipped element every animation frame with the frame interval", async ({ mount }) => {
        const cmp = await mount(<ElementBoundingRectHarness {...PARTLY_CLIPPED} clippedMoveCheckInterval="frame" />);
        const rectY = cmp.getByTestId("rect-y");
        await expect(rectY).not.toHaveText("0");
        const initialY = Number(await rectY.textContent());

        await cmp.getByTestId("move").click();

        // Well below the 1000 ms default interval
        await expect(rectY).toHaveText(String(initialY - 50), { timeout: 500 });
    });

    test("does not check clipped elements with the off interval", async ({ mount, page }) => {
        const cmp = await mount(<ElementBoundingRectHarness {...PARTLY_CLIPPED} clippedMoveCheckInterval="off" />);
        const rectY = cmp.getByTestId("rect-y");
        await expect(rectY).not.toHaveText("0");
        const initialY = Number(await rectY.textContent());

        await cmp.getByTestId("move").click();
        await page.waitForTimeout(1500);

        await expect(rectY).toHaveText(String(initialY));
    });

    test("picks up a sibling move of a fully clipped element", async ({ mount }) => {
        // Starts below the 400px clipping container and moves into it, while staying outside the previously observed rect
        const cmp = await mount(<ElementBoundingRectHarness initialSpacerHeightPx={450} moveByPx={-100} />);
        const rectY = cmp.getByTestId("rect-y");
        await expect(rectY).not.toHaveText("0");
        const initialY = Number(await rectY.textContent());

        await cmp.getByTestId("move").click();

        await expect(rectY).toHaveText(String(initialY - 100));
    });

    test("checks a partly clipped element without re-creating its IntersectionObserver", async ({ mount, page }) => {
        await countIntersectionObservers(page);

        await mount(<ElementBoundingRectHarness {...PARTLY_CLIPPED} />);

        await page.waitForTimeout(300);
        const countAfterMount = await readIntersectionObserverCount(page);
        // Spans two checks with the default 1000 ms interval
        await page.waitForTimeout(2500);

        expect(await readIntersectionObserverCount(page)).toBe(countAfterMount);
    });
});
