import type { StatusMessage } from "@framework/ModuleInstanceStatusController";
import type { AddStatusOptions, StatusWriter } from "@framework/StatusWriter";

import { isVisualizationLoading, type VisualizationGroup } from "../VisualizationAssembler";

type VisualizationStatuses = Pick<
    VisualizationGroup<any>,
    | "aggregatedErrorMessages"
    | "aggregatedWarningMessages"
    | "aggregatedActionRequiredMessages"
    | "aggregatedDashboardSettingMessages"
    | "numLoadingDataProviders"
    | "isRestoringState"
>;

/**
 * Reports what the visualization assembler collected from the data providers as statuses: loading, errors, warnings,
 * invalid settings (action required) and unavailable dashboard values. Call it during render with a render writer.
 */
export function reportVisualizationStatuses(
    statusWriter: StatusWriter,
    product: VisualizationStatuses | null | undefined,
): void {
    if (!product) {
        return;
    }

    statusWriter.setLoading(isVisualizationLoading(product));

    for (const message of product.aggregatedErrorMessages) {
        statusWriter.addError(...toMessageAndOptions(message));
    }
    for (const message of product.aggregatedWarningMessages) {
        statusWriter.addWarning(...toMessageAndOptions(message));
    }
    for (const message of product.aggregatedActionRequiredMessages) {
        statusWriter.flagActionRequired(...toMessageAndOptions(message));
    }
    for (const { dashboardSettingLabel, message } of product.aggregatedDashboardSettingMessages) {
        statusWriter.flagDashboardSettingUnavailable(dashboardSettingLabel, message);
    }
}

// Providers may still report messages of the old status system, which can name the endpoint
function toMessageAndOptions(message: StatusMessage | string): [string, AddStatusOptions | undefined] {
    if (typeof message === "string") {
        return [message, undefined];
    }
    return [message.message, message.endpoint ? { additionalInfo: { endpoint: message.endpoint } } : undefined];
}
