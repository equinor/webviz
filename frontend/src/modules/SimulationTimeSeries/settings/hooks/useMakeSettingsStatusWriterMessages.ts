import React from "react";

import { useAtomValue } from "jotai";

import type { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import type { StackedStatusItem, StatusStack } from "@framework/ModuleInstanceStatusManager";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { isQueryLoading } from "@framework/utils/queryUtils";
import type { FieldAnnotations } from "@lib/components/Setting";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";
import { makeVectorStatusDetails, summarizeVectorsPerEnsemble } from "@modules/SimulationTimeSeries/utils/statusUtils";

import type { Interfaces } from "../../interfaces";
import { selectedVectorNamesAtom } from "../atoms/baseAtoms";
import { ensembleVectorListsHelperAtom } from "../atoms/derivedAtoms";
import { selectedEnsembleIdentsAtom } from "../atoms/persistableFixableAtoms";
import { vectorListQueriesAtom } from "../atoms/queryAtoms";

const MISSING_VECTORS_STACK: StatusStack = {
    key: "missing-vectors",
    title: "Vectors missing in some ensembles",
    summarize: summarizeMissingVectors,
};

function summarizeMissingVectors(items: readonly StackedStatusItem[]): string {
    return summarizeVectorsPerEnsemble(items, "missing in");
}

/**
 * Single place for all status writes for the SimulationTimeSeries settings:
 * - Reports vector list query errors.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every
 *   field's error annotations are reported as ActionRequired without each field wiring it manually. Fields
 *   controlled by a dashboard setting are skipped.
 * - Warns when a valid selected vector does not exist in one of several selected ensembles. Vectors that exist in
 *   none of them are invalid, which is shown on the field only.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const statusWriter = useStatusWriter(settingsContext);
    const annotationsStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });
    const vectorListQueries = useAtomValue(vectorListQueriesAtom);
    const ensembleSet = useAtomValue(EnsembleSetAtom);
    const ensembleVectorListsHelper = useAtomValue(ensembleVectorListsHelperAtom);
    const selectedEnsembleIdents = useAtomValue(selectedEnsembleIdentsAtom).value ?? [];
    const selectedVectorNames = useAtomValue(selectedVectorNamesAtom);

    statusWriter.setLoading(vectorListQueries.some(isQueryLoading));
    reportQueryErrors(statusWriter, vectorListQueries);
    useLogQueries(settingsContext, vectorListQueries);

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

    function warnIfVectorsMissingInEnsemble(ensembleIdent: RegularEnsembleIdent | DeltaEnsembleIdent) {
        const ensembleDisplayName =
            ensembleSet.findEnsemble(ensembleIdent)?.getDisplayName() ?? ensembleIdent.toString();

        for (const vectorName of selectedVectorNames) {
            if (ensembleVectorListsHelper.isVectorInEnsemble(ensembleIdent, vectorName)) {
                continue;
            }
            statusWriter.addWarning(`Vector ${vectorName} does not exist in ensemble ${ensembleDisplayName}`, {
                stack: MISSING_VECTORS_STACK,
                additionalInfo: makeVectorStatusDetails(vectorName, ensembleDisplayName),
                log: true,
            });
        }
    }

    selectedEnsembleIdents.forEach((ensembleIdent, index) => {
        const query = vectorListQueries[index];
        if (query?.isEnabled && query.isSuccess) {
            warnIfVectorsMissingInEnsemble(ensembleIdent);
        }
    });

    return { handlePanelAnnotationsChange };
}
