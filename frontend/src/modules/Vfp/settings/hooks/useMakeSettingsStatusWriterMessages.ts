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
import {
    effectiveRealizationNumberAtom,
    isRealizationDashboardControlledAtom,
    selectedEnsembleIdentAtom,
} from "../atoms/persistableFixableAtoms";
import { vfpTableQueryAtom, vfpTablesQueryAtom } from "../atoms/queryAtoms";

/**
 * Single place for all status writes for the Vfp settings:
 * - Reports and logs the VFP table and table number query errors.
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

    const vfpTableQuery = useAtomValue(vfpTableQueryAtom);
    const vfpTablesQuery = useAtomValue(vfpTablesQueryAtom);
    const selectedEnsembleIdent = useAtomValue(selectedEnsembleIdentAtom);
    const effectiveRealizationNumber = useAtomValue(effectiveRealizationNumberAtom);
    const isRealizationDashboardControlled = useAtomValue(isRealizationDashboardControlledAtom);

    // reportQueryErrors and useLogQueries ignore disabled queries, which keep a cached error for an invalid selection
    reportQueryErrors(statusWriter, [vfpTableQuery, vfpTablesQuery]);
    useLogQueries(settingsContext, [vfpTableQuery, vfpTablesQuery]);

    if (
        isRealizationDashboardControlled &&
        selectedEnsembleIdent.isValidInContext &&
        !effectiveRealizationNumber.isValidInContext &&
        !effectiveRealizationNumber.isLoading &&
        !effectiveRealizationNumber.isBlocked &&
        !effectiveRealizationNumber.depsHaveError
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
