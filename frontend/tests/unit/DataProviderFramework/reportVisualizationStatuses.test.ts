import { describe, expect, it } from "vitest";

import { Origin } from "@framework/ModuleInstanceStatusController";
import type { AddStatusOptions, StatusWriter } from "@framework/StatusWriter";
import { reportVisualizationStatuses } from "@modules/_shared/DataProviderFramework/visualization/utils/reportVisualizationStatuses";

type WrittenStatus = { method: string; label?: string; message: string; options?: AddStatusOptions };

function makeStatusWriter(): { statusWriter: StatusWriter; written: WrittenStatus[]; loading: boolean[] } {
    const written: WrittenStatus[] = [];
    const loading: boolean[] = [];
    const statusWriter: StatusWriter = {
        addError: (message, options) => written.push({ method: "addError", message, options }),
        addWarning: (message, options) => written.push({ method: "addWarning", message, options }),
        flagActionRequired: (message, options) => written.push({ method: "flagActionRequired", message, options }),
        flagDashboardSettingUnavailable: (label, message, options) =>
            written.push({ method: "flagDashboardSettingUnavailable", label, message, options }),
        addRetryableError: (message, _retry, options) =>
            written.push({ method: "addRetryableError", message, options }),
        set: () => {},
        clear: () => {},
        setLoading: (isLoading) => loading.push(isLoading),
    };
    return { statusWriter, written, loading };
}

describe("reportVisualizationStatuses", () => {
    it("reports each collected kind of message in its category, with the endpoint of old status messages", () => {
        const { statusWriter, written, loading } = makeStatusWriter();

        reportVisualizationStatuses(statusWriter, {
            aggregatedErrorMessages: [{ message: "Failed", origin: Origin.API, endpoint: "/api/surface" }],
            aggregatedWarningMessages: ["Realization 3 missing"],
            aggregatedActionRequiredMessages: ["Surface: invalid Attribute"],
            aggregatedDashboardSettingMessages: [
                {
                    dashboardSettingLabel: "Realization",
                    message: "Surface: dashboard setting unavailable: Realization",
                },
            ],
            numLoadingDataProviders: 1,
            isRestoringState: false,
        });

        expect(loading).toEqual([true]);
        expect(written).toEqual([
            { method: "addError", message: "Failed", options: { additionalInfo: { endpoint: "/api/surface" } } },
            { method: "addWarning", message: "Realization 3 missing", options: undefined },
            { method: "flagActionRequired", message: "Surface: invalid Attribute", options: undefined },
            {
                method: "flagDashboardSettingUnavailable",
                label: "Realization",
                message: "Surface: dashboard setting unavailable: Realization",
                options: undefined,
            },
        ]);
    });
});
