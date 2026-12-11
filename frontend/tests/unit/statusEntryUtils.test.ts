import { describe, expect, it } from "vitest";

import type { StatusEntry } from "@framework/internal/PrivateModuleInstanceStatusManager";
import { makeDisplayedStatusEntries, makeUnavailableDashboardSettingsText } from "@framework/internal/statusEntryUtils";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";

function makeEntry(category: StatusCategory, message: string, additionalInfo: StatusEntry["additionalInfo"] = null) {
    const entry: StatusEntry = {
        id: message,
        identity: message,
        groupKey: ["view", "test"],
        category,
        message,
        additionalInfo,
        canRetry: false,
        stack: null,
    };
    return entry;
}

describe("makeDisplayedStatusEntries", () => {
    it("keeps only statuses about the settings while loading", () => {
        const entries = [
            makeEntry(StatusCategory.WARNING, "Warning"),
            makeEntry(StatusCategory.DATA_ERROR, "Error"),
            makeEntry(StatusCategory.ACTION_REQUIRED, "Invalid"),
            makeEntry(StatusCategory.DASHBOARD_SETTING_UNAVAILABLE, "Unavailable"),
        ];

        const displayed = makeDisplayedStatusEntries(entries, true);

        expect(displayed.map((entry) => entry.message)).toEqual(["Invalid", "Unavailable"]);
    });
});

describe("makeUnavailableDashboardSettingsText", () => {
    it("lists each unavailable dashboard setting once", () => {
        const entries = [
            makeEntry(StatusCategory.DASHBOARD_SETTING_UNAVAILABLE, "Surface", { dashboardSetting: "Realization" }),
            makeEntry(StatusCategory.DASHBOARD_SETTING_UNAVAILABLE, "Grid", { dashboardSetting: "Realization" }),
            makeEntry(StatusCategory.DASHBOARD_SETTING_UNAVAILABLE, "Grid time", { dashboardSetting: "Time" }),
        ];

        expect(makeUnavailableDashboardSettingsText(entries)).toBe("Unavailable dashboard settings: Realization, Time");
        expect(makeUnavailableDashboardSettingsText(entries.slice(0, 2))).toBe(
            "Unavailable dashboard setting: Realization",
        );
    });
});
