import type { EnsembleSet } from "@framework/EnsembleSet";

import { makeUniqueTableNamesIntersection, type TableDefinitionsForEnsembleIdent } from "./TableDefinitionsAccessor";

/**
 * Warning for the selected ensembles' effect on the available table names, which are the names present in all
 * selected ensembles: ensembles without any tables, and ensembles with tables but none in common.
 */
export function makeTableNamesWarning(
    tableDefinitionsPerEnsembleIdent: TableDefinitionsForEnsembleIdent[],
    ensembleSet: EnsembleSet,
    isLoading?: boolean,
): string | null {
    if (isLoading) {
        return null;
    }

    const ensemblesWithoutTables = tableDefinitionsPerEnsembleIdent.filter((el) => el.tableDefinitions.length === 0);

    if (ensemblesWithoutTables.length > 0) {
        const names = ensemblesWithoutTables
            .map((el) => ensembleSet.findEnsemble(el.ensembleIdent)?.getDisplayName() ?? el.ensembleIdent.toString())
            .join(", ");
        const message = `No inplace volumes tables found for ${names}.`;
        return tableDefinitionsPerEnsembleIdent.length > 1
            ? `${message} Table sources must be available in all selected ensembles.`
            : message;
    }

    if (
        tableDefinitionsPerEnsembleIdent.length > 1 &&
        makeUniqueTableNamesIntersection(tableDefinitionsPerEnsembleIdent).length === 0
    ) {
        return "Selected ensembles have no table sources in common.";
    }

    return null;
}
