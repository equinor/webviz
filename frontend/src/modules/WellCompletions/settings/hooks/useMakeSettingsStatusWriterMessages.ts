import React from "react";

import { useAtomValue } from "jotai";

import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import type { FieldAnnotations } from "@lib/components/Setting";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { RealizationMode } from "../../typesAndEnums";
import { isTimeAggregationEnabledAtom, realizationModeAtom } from "../atoms/baseAtoms";
import {
    effectiveCompletionDateIndexAtom,
    effectiveRealizationAtom,
    isCompletionDateIndexDashboardControlledAtom,
    isRealizationDashboardControlledAtom,
    selectedEnsembleIdentAtom,
} from "../atoms/persistableFixableAtoms";
import { wellCompletionsQueryAtom, wellCompletionsWarningsAtom } from "../atoms/queryAtoms";

/**
 * Single place for all status writes for the WellCompletions settings:
 * - Reports and logs the well completions query errors, and reports the warnings from the back-end.
 * - Flags the dashboard realization and time as unavailable when they control the module but are invalid here.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every field's error
 *   annotations are reported as ActionRequired. Annotations from dashboard settings are skipped, as these are
 *   reported as unavailable dashboard settings instead.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const statusWriter = useStatusWriter(settingsContext);
    const annotationsStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });

    const wellCompletionsQuery = useAtomValue(wellCompletionsQueryAtom);
    const wellCompletionsWarnings = useAtomValue(wellCompletionsWarningsAtom);
    const selectedEnsembleIdent = useAtomValue(selectedEnsembleIdentAtom);
    const realizationMode = useAtomValue(realizationModeAtom);
    const effectiveRealization = useAtomValue(effectiveRealizationAtom);
    const isRealizationDashboardSettingActive = useAtomValue(isRealizationDashboardControlledAtom);
    const isTimeAggregationEnabled = useAtomValue(isTimeAggregationEnabledAtom);
    const effectiveCompletionDateIndex = useAtomValue(effectiveCompletionDateIndexAtom);
    const isTimeDashboardSettingActive = useAtomValue(isCompletionDateIndexDashboardControlledAtom);

    // Disabled queries (e.g. invalid selection) are ignored, so a stale cached error is not reported
    reportQueryErrors(statusWriter, [wellCompletionsQuery]);
    useLogQueries(settingsContext, [wellCompletionsQuery]);

    if (wellCompletionsQuery.isEnabled) {
        propagateWarningsToStatusWriter(wellCompletionsWarnings, statusWriter);
    }

    // The dashboard realization and time only apply to a single realization and a single time step
    const isRealizationDashboardControlled =
        isRealizationDashboardSettingActive && realizationMode === RealizationMode.SINGLE;
    const isTimeDashboardControlled = isTimeDashboardSettingActive && !isTimeAggregationEnabled;

    if (
        isRealizationDashboardControlled &&
        selectedEnsembleIdent.isValidInContext &&
        !effectiveRealization.isValidInContext &&
        !effectiveRealization.isLoading &&
        !effectiveRealization.isBlocked &&
        !effectiveRealization.depsHaveError
    ) {
        statusWriter.flagDashboardSettingUnavailable(
            REALIZATION_DASHBOARD_SETTING.label,
            "The dashboard realization is not available here.",
        );
    }
    if (
        isTimeDashboardControlled &&
        selectedEnsembleIdent.isValidInContext &&
        !effectiveCompletionDateIndex.isValidInContext &&
        !effectiveCompletionDateIndex.isLoading &&
        !effectiveCompletionDateIndex.isBlocked &&
        !effectiveCompletionDateIndex.depsHaveError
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

    // Return object containing named handlers for panel annotations and other status updates
    return { handlePanelAnnotationsChange };
}
