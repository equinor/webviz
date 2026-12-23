import React from "react";

import { useAtomValue } from "jotai";

import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import type { FieldAnnotations } from "@lib/components/Setting";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { effectiveTimestampUtcMsAtom, isTimestampDashboardControlledAtom } from "../atoms/dashboardSettingAtoms";
import { selectedEnsembleIdentsAtom } from "../atoms/persistableFixableAtoms";
import { rftTableDefinitionQueriesAtom } from "../atoms/queryAtoms";

/**
 * Single place for all status writes for the Rft settings:
 * - Reports and logs the RFT table definition query errors.
 * - Flags the dashboard time as unavailable when it controls the module but is invalid here.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every field's error
 *   annotations are reported as ActionRequired. Annotations from dashboard settings are skipped, as these are
 *   reported as unavailable dashboard settings instead.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const statusWriter = useStatusWriter(settingsContext);
    const annotationsStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });

    const tableDefinitionQueries = useAtomValue(rftTableDefinitionQueriesAtom);
    const selectedEnsembleIdents = useAtomValue(selectedEnsembleIdentsAtom);
    const effectiveTimestamp = useAtomValue(effectiveTimestampUtcMsAtom);
    const isTimestampDashboardControlled = useAtomValue(isTimestampDashboardControlledAtom);

    reportQueryErrors(statusWriter, tableDefinitionQueries);
    useLogQueries(settingsContext, tableDefinitionQueries);

    if (
        isTimestampDashboardControlled &&
        effectiveTimestamp.value !== null &&
        selectedEnsembleIdents.isValidInContext &&
        !effectiveTimestamp.isValidInContext &&
        !effectiveTimestamp.isLoading &&
        !effectiveTimestamp.isBlocked &&
        !effectiveTimestamp.depsHaveError
    ) {
        statusWriter.flagDashboardSettingUnavailable(
            TIME_DASHBOARD_SETTING.label,
            "The dashboard time is not available here.",
        );
    }

    const handlePanelAnnotationsChange = React.useCallback(
        function handlePanelAnnotationsChange(annotations: FieldAnnotations) {
            annotationsStatusWriter.set(
                Object.entries(annotations).flatMap(([fieldId, fieldAnnotations]) => {
                    const error = fieldAnnotations.find(
                        (annotation) => annotation.type === "error" && annotation.source !== "dashboardSetting",
                    );
                    return error
                        ? [{ category: StatusCategory.ACTION_REQUIRED, key: fieldId, message: error.message }]
                        : [];
                }),
            );
        },
        [annotationsStatusWriter],
    );

    return { handlePanelAnnotationsChange };
}
