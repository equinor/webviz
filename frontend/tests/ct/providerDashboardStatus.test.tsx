import { expect, test } from "@playwright/experimental-ct-react";

import { ProviderDashboardStatusHarness } from "./support/ProviderDashboardStatusHarness";

test("shows unavailable dashboard values as information in the provider header", async ({ mount, page }) => {
    await page.evaluate(() => {
        const portal = document.createElement("div");
        portal.id = "portal-root";
        document.body.appendChild(portal);
    });
    const component = await mount(<ProviderDashboardStatusHarness />);
    const status = component.getByTestId("provider-status");
    const header = component.locator("[data-dpf-header]");

    await component.getByRole("button", { name: "Available", exact: true }).click();
    await expect(status).toHaveText("SUCCESS");
    await component.getByRole("button", { name: "Unavailable", exact: true }).click();

    await expect(status).toHaveText("DASHBOARD_SETTING_UNAVAILABLE");
    await expect(component.getByTestId("dashboard-messages")).toHaveText(
        "Surface: dashboard setting unavailable: Realization",
    );
    await expect(header).toHaveClass(/bg-info-canvas!/);
    await expect(component.getByRole("button", { name: "Unavailable dashboard settings - show the settings" })).toBeVisible();
    await expect(
        component.getByRole("button", { name: "Unavailable dashboard settings - show the settings" }).getByTestId("BlockIcon"),
    ).toBeVisible();
    await expect(component.getByRole("button", { name: "Invalid settings - show the settings" })).toHaveCount(0);

    await component.getByRole("button", { name: "Available", exact: true }).click();
    await expect(status).toHaveText("SUCCESS");
    await expect(component.getByTestId("dashboard-messages")).toBeEmpty();
    await expect(component.getByRole("button", { name: "Unavailable dashboard settings - show the settings" })).toHaveCount(0);
});