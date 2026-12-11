import { expect, test } from "@playwright/experimental-ct-react";

import { ElementBoundingRectHarness } from "./support/ElementBoundingRectHarness";

test.use({ viewport: { width: 800, height: 600 } });

test.describe("useElementBoundingRect", () => {
    test("does not keep recreating its IntersectionObserver while nothing changes", async ({ mount, page }) => {
        // The component-test page is already loaded, so patch it directly instead of with an init script
        await page.evaluate(function countIntersectionObservers() {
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

        await mount(<ElementBoundingRectHarness />);

        function readCount() {
            return page.evaluate(
                () =>
                    (window as unknown as { __intersectionObserverCounter: { count: number } })
                        .__intersectionObserverCounter.count,
            );
        }

        await page.waitForTimeout(300);
        const countAfterMount = await readCount();
        await page.waitForTimeout(500);

        expect(await readCount()).toBe(countAfterMount);
    });

    test("picks up a move caused by a sibling", async ({ mount }) => {
        const cmp = await mount(<ElementBoundingRectHarness />);
        const initialY = Number(await cmp.getByTestId("rect-y").textContent());

        await cmp.getByTestId("move").click();

        await expect(cmp.getByTestId("rect-y")).toHaveText(String(initialY + 50));
    });
});
