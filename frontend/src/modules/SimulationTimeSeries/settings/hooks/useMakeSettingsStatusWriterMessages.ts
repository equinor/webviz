import React from "react";

import { useAtomValue } from "jotai";

import type { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import type { StackedStatusItem, StatusStack } from "@framework/ModuleInstanceStatus";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import type { SettingAnnotation } from "@lib/components/Setting";
import { useFlagActionRequiredToStatusWriter } from "@modules/_shared/hooks/useAddStatusWriterMessages";
import { propagateQueryErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";
import type { FieldAnnotations } from "@lib/components/Setting";
import { useLogQueries } from "@modules/_shared/hooks/useLogQueries";
import { propagateQueryWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";
import { joinStringArrayToHumanReadableString } from "@modules/SimulationTimeSeries/utils/stringUtils";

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
    const vectorNamesPerEnsemble = new Map<string, string[]>();
    for (const item of items) {
        const ensembleName = String(item.additionalInfo?.ensemble ?? "");
        const vectorName = String(item.additionalInfo?.vector ?? "");
        const vectorNames = vectorNamesPerEnsemble.get(ensembleName) ?? [];
        vectorNames.push(vectorName);
        vectorNamesPerEnsemble.set(ensembleName, vectorNames);
    }

    return Array.from(vectorNamesPerEnsemble.entries())
        .map(function makeEnsembleSummary([ensembleName, vectorNames]) {
            return `${joinStringArrayToHumanReadableString(vectorNames)} missing in ${ensembleName}`;
        })
        .join("; ");
}

/**
 * Single place for all status writes for the SimulationTimeSeries settings:
 * - Reports vector list query errors and warnings.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every
 *   field's error annotations are reported as ActionRequired without each field wiring it manually.
 * - Warns when a valid selected vector does not exist in one of several selected ensembles. Vectors that exist in
 *   none of them are invalid, which is shown on the field only.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const statusWriter = useStatusWriter(settingsContext, { groupKey: ["data"] });
    const annotationsStatusWriter = useStatusWriter(settingsContext, {
        groupKey: ["annotations"],
        resetOnRender: false,
    });
    const vectorListQueries = useAtomValue(vectorListQueriesAtom);
    const ensembleSet = useAtomValue(EnsembleSetAtom);
    const ensembleVectorListsHelper = useAtomValue(ensembleVectorListsHelperAtom);
    const selectedEnsembleIdents = useAtomValue(selectedEnsembleIdentsAtom).value ?? [];
    const selectedVectorNames = useAtomValue(selectedVectorNamesAtom);

    reportQueryErrors(statusWriter, vectorListQueries);

    propagateQueryWarningsToStatusWriter(vectorListQueries, statusWriter);

    useLogQueries(settingsContext, vectorListQueries, function makeVectorListLabel(index) {
        const ensembleIdent = selectedEnsembleIdents[index];
        const ensembleName = ensembleIdent
            ? (ensembleSet.findEnsemble(ensembleIdent)?.getDisplayName() ?? ensembleIdent.toString())
            : "unknown ensemble";
        return `vector list for ${ensembleName}`;
    });

    const handlePanelAnnotationsChange = React.useCallback(
        function handlePanelAnnotationsChange(annotations: FieldAnnotations) {
            annotationsStatusWriter.set(
                Object.entries(annotations).flatMap(([fieldId, fieldAnnotations]) => {
                    const error = fieldAnnotations.find((annotation) => annotation.type === "error");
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
                additionalInfo: { vector: vectorName, ensemble: ensembleDisplayName },
            });
        }
    }

    for (const ensembleIdent of selectedEnsembleIdents) {
        warnIfVectorsMissingInEnsemble(ensembleIdent);
    }

    return { handlePanelAnnotationsChange };
}
