import { expect, test } from "@playwright/experimental-ct-react";

import { TransientStatusBannerHarness } from "./support/TransientStatusBannerHarness";

test("defers statuses arriving while hidden", async ({ mount }) => {
    const component = await mount(<TransientStatusBannerHarness visible messages={[]} />);

    await component.update(<TransientStatusBannerHarness visible={false} messages={["Warning"]} />);
    await expect(component.getByTestId("banner")).toHaveCount(0);

    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    await expect(component.getByTestId("banner")).toHaveText("Warning");
});

test("reannounces a dismissed status that resolves and returns while hidden", async ({ mount }) => {
    const component = await mount(<TransientStatusBannerHarness visible messages={[]} />);

    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    const countdown = component.getByTestId("countdown");
    await expect.poll(() => countdown.evaluate((element) => element.getAnimations().length)).toBe(1);
    await countdown.evaluate((element) => element.getAnimations()[0].finish());
    await expect(component.getByTestId("banner")).toHaveCount(0);

    await component.update(<TransientStatusBannerHarness visible={false} messages={["Warning"]} />);
    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    await expect(component.getByTestId("banner")).toHaveCount(0);

    await component.update(<TransientStatusBannerHarness visible={false} messages={[]} />);
    await component.update(<TransientStatusBannerHarness visible={false} messages={["Warning"]} />);
    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    await expect(component.getByTestId("banner")).toHaveText("Warning");
});

test("pauses an existing countdown while hidden and resumes it on return", async ({ mount, page }) => {
    const component = await mount(<TransientStatusBannerHarness visible messages={[]} />);
    await page.evaluate(() => {
        Object.defineProperty(document, "hasFocus", { configurable: true, value: () => true });
        window.dispatchEvent(new Event("focus"));
    });

    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    const countdown = component.getByTestId("countdown");
    await expect(countdown).toBeAttached();
    await expect.poll(() => countdown.evaluate((element) => element.getAnimations()[0]?.playState)).toBe("running");

    await component.update(<TransientStatusBannerHarness visible={false} messages={["Warning"]} />);
    await expect.poll(() => countdown.evaluate((element) => element.getAnimations()[0]?.playState)).toBe("paused");

    await component.update(<TransientStatusBannerHarness visible messages={["Warning"]} />);
    await expect.poll(() => countdown.evaluate((element) => element.getAnimations()[0]?.playState)).toBe("running");
    await countdown.evaluate((element) => element.getAnimations()[0].finish());
    await expect(component.getByTestId("banner")).toHaveCount(0);
});
