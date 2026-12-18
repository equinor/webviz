import { useAtomValue } from "jotai";

import type { InplaceVolumesStatisticalTableData_api, InplaceVolumesTableData_api } from "@api";
import type { EnsembleSet } from "@framework/EnsembleSet";
import type { ViewContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import {
    makeDeltaRealizationAlignmentWarnings,
    makeDeltaRealizationCountWarnings,
} from "@modules/_shared/ensembleDeltaWarnings";
import {
    makeDroppedFluidSelectionWarnings,
    makeUnmatchedDeltaRowWarnings,
} from "@modules/_shared/InplaceVolumes/deltaEnsembleWarnings";
import {
    makeDroppedSensitivityRowsWarning,
    makeSensitivityCasesWithoutRealizationsWarning,
    SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE,
} from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { filterAtom, isSensitivityEnsembleSelectionBlockedAtom, resultNamesAtom } from "../atoms/baseAtoms";
import {
    activeQueriesResultAtom,
    indicesWithValuesAtom,
    sensitivityCasesWithoutRealizationsAtom,
} from "../atoms/derivedAtoms";

// Type guard for InplaceVolumesTableData
function isInplaceVolumesTableData(
    obj: InplaceVolumesTableData_api | InplaceVolumesStatisticalTableData_api,
): obj is InplaceVolumesTableData_api {
    return obj && typeof obj === "object" && "resultColumns" in obj;
}

// Type guard for InplaceVolumesStatisticalTableData
function isInplaceVolumesStatisticalTableData(
    obj: InplaceVolumesTableData_api | InplaceVolumesStatisticalTableData_api,
): obj is InplaceVolumesStatisticalTableData_api {
    return obj && typeof obj === "object" && "resultColumnStatistics" in obj;
}

export function useMakeViewStatusWriterMessages(viewContext: ViewContext<Interfaces>, ensembleSet: EnsembleSet) {
    const statusWriter = useStatusWriter(viewContext);
    const activeQueriesResult = useAtomValue(activeQueriesResultAtom);
    const indicesValues = useAtomValue(indicesWithValuesAtom);
    const resultNames = useAtomValue(resultNamesAtom);
    const filter = useAtomValue(filterAtom);
    const isSensitivityEnsembleSelectionBlocked = useAtomValue(isSensitivityEnsembleSelectionBlockedAtom);
    const sensitivityCasesWithoutRealizations = useAtomValue(sensitivityCasesWithoutRealizationsAtom);

    statusWriter.setLoading(activeQueriesResult.isFetching);
    reportQueryErrors(statusWriter, activeQueriesResult.queryResults);
    useLogQueries(viewContext, activeQueriesResult.queryResults);

    for (const warning of new Set(activeQueriesResult.warnings)) {
        statusWriter.addWarning(warning, { log: true });
    }

    if (isSensitivityEnsembleSelectionBlocked) {
        statusWriter.addError(SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE);
    }

    if (activeQueriesResult.numDroppedSensitivityRows > 0) {
        statusWriter.addWarning(makeDroppedSensitivityRowsWarning(activeQueriesResult.numDroppedSensitivityRows), {
            log: true,
        });
    }

    if (sensitivityCasesWithoutRealizations.length > 0) {
        statusWriter.addWarning(makeSensitivityCasesWithoutRealizationsWarning(sensitivityCasesWithoutRealizations), {
            log: true,
        });
    }

    for (const elm of indicesValues) {
        if (elm.values.length === 0) {
            statusWriter.addWarning(`Select at least one filter value for ${elm.indexColumn.valueOf()}`);
        }
    }

    for (const warning of makeDeltaRealizationCountWarnings(filter?.ensembleIdents ?? [], ensembleSet)) {
        statusWriter.addWarning(warning, { log: true });
    }

    for (const warning of makeDeltaRealizationAlignmentWarnings(filter?.ensembleIdents ?? [], ensembleSet)) {
        statusWriter.addWarning(warning, { log: true });
    }

    for (const warning of makeDroppedFluidSelectionWarnings(activeQueriesResult.droppedFluidSelections, ensembleSet)) {
        statusWriter.addWarning(warning, { log: true });
    }

    for (const warning of makeUnmatchedDeltaRowWarnings(activeQueriesResult.unmatchedRows, ensembleSet)) {
        statusWriter.addWarning(warning, { log: true });
    }

    // Due to no throw in back-end for missing/non-existing result for specific tables, we should compare
    // the retrieved result columns with the requested columns
    for (const tableData of activeQueriesResult.tablesData) {
        // Per unique inplace volumes table (RegularEnsembleIdent, tableName) we have a query result
        const queryData = tableData.data;

        // Result columns across all fluid selections
        const tableResultColumnsUnion = new Set<string>();
        for (const fluidSelectionTable of queryData.tableDataPerFluidSelection) {
            if (isInplaceVolumesTableData(fluidSelectionTable)) {
                fluidSelectionTable.resultColumns.forEach((col) => tableResultColumnsUnion.add(col.columnName));
            }
            if (isInplaceVolumesStatisticalTableData(fluidSelectionTable)) {
                fluidSelectionTable.resultColumnStatistics.forEach((col) =>
                    tableResultColumnsUnion.add(col.columnName),
                );
            }
        }

        // Find result name missing in the result columns
        const missingResultNames = resultNames.filter((result) => !tableResultColumnsUnion.has(result));

        // List missing result names for specific table. Note fluid selection is not considered here, as
        // the result columns will be visible in the table component if they are present in any of the fluid selections
        if (missingResultNames.length > 0) {
            statusWriter.addWarning(
                `Missing result names for Table "${tableData.tableName}": ${missingResultNames.join(", ")}`,
            );
        }
    }
}
