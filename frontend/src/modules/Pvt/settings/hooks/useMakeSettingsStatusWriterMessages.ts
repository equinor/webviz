import React from "react";

import { useAtomValue } from "jotai";

import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import type { FieldAnnotations } from "@lib/components/Setting";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { GroupBy } from "../../typesAndEnums";
import { selectedGroupByAtom } from "../atoms/baseAtoms";
import {
    effectiveRealizationNumbersAtom,
    isRealizationDashboardControlledAtom,
    selectedEnsembleIdentsAtom,
} from "../atoms/persistableFixableAtoms";
import { pvtDataQueriesAtom } from "../atoms/queryAtoms";

/**
 * Single place for all status writes for the Pvt settings:
 * - Reports and logs the PVT data query errors.
 * - Flags the dashboard realization as unavailable when it controls the module but is invalid here.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every field's error
 *   annotations are reported as ActionRequired. Annotations from dashboard settings are skipped, as these are
 *   reported as unavailable dashboard settings instead.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const statusWriter = useStatusWriter(settingsContext);
    const annotationsStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });

    const pvtDataQueries = useAtomValue(pvtDataQueriesAtom);
    const selectedEnsembleIdents = useAtomValue(selectedEnsembleIdentsAtom);
    const effectiveRealizations = useAtomValue(effectiveRealizationNumbersAtom);
    const isRealizationDashboardControlledAtomValue = useAtomValue(isRealizationDashboardControlledAtom);
    const selectedGroupBy = useAtomValue(selectedGroupByAtom);

    const isRealizationDashboardControlled =
        isRealizationDashboardControlledAtomValue && selectedGroupBy === GroupBy.PVT_NUM;

    reportQueryErrors(statusWriter, pvtDataQueries.queryResults);
    useLogQueries(settingsContext, pvtDataQueries.queryResults);

    if (
        isRealizationDashboardControlled &&
        selectedEnsembleIdents.isValidInContext &&
        !effectiveRealizations.isValidInContext &&
        !effectiveRealizations.isLoading &&
        !effectiveRealizations.isBlocked &&
        !effectiveRealizations.depsHaveError
    ) {
        statusWriter.flagDashboardSettingUnavailable(
            REALIZATION_DASHBOARD_SETTING.label,
            "The dashboard realization is not available here.",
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
