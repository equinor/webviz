import type { StackedStatusItem, StatusAdditionalInfo } from "@framework/ModuleInstanceStatusManager";

import { joinStringArrayToHumanReadableString } from "./stringUtils";

/** Details of a status about a vector in an ensemble, as read by `summarizeVectorsPerEnsemble` */
export function makeVectorStatusDetails(vectorName: string, ensembleName: string): StatusAdditionalInfo {
    return { vector: vectorName, ensemble: ensembleName };
}

/**
 * Summarizes stacked statuses made with `makeVectorStatusDetails` per ensemble, each vector once.
 *
 * Example with relation "missing in": "FOPT and FWPT missing in Ens A; FGPT missing in Ens B"
 */
export function summarizeVectorsPerEnsemble(items: readonly StackedStatusItem[], relation: string): string {
    const vectorNamesPerEnsemble = new Map<string, Set<string>>();
    for (const item of items) {
        const ensembleName = String(item.additionalInfo?.ensemble ?? "");
        const vectorName = String(item.additionalInfo?.vector ?? "");
        const vectorNames = vectorNamesPerEnsemble.get(ensembleName) ?? new Set<string>();
        vectorNames.add(vectorName);
        vectorNamesPerEnsemble.set(ensembleName, vectorNames);
    }

    return Array.from(vectorNamesPerEnsemble.entries())
        .map(function makeEnsembleSummary([ensembleName, vectorNames]) {
            return `${joinStringArrayToHumanReadableString(Array.from(vectorNames))} ${relation} ${ensembleName}`;
        })
        .join("; ");
}
