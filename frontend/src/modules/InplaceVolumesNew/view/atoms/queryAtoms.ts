import { atom } from "jotai";

import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { makeDistinguishableEnsembleDisplayNameFunc } from "@modules/_shared/ensembleNameUtils";
import {
    makeAggregatedPerRealizationDeltaTableDataQueryOptions,
    makeAggregatedPerRealizationTableDataQueryOptions,
} from "@modules/_shared/InplaceVolumes/queryHooks";
import { addSensitivityColumnToTablesData } from "@modules/_shared/InplaceVolumes/sensitivityUtils";

import { areTableDefinitionSelectionsValidAtom, resultNameAtom } from "./baseAtoms";
import {
    areSelectedTablesComparableAtom,
    deltaEnsembleIdentsWithRealizationsAtom,
    ensembleIdentsWithRealizationsAtom,
    groupByIndicesAtom,
    indicesWithValuesAtom,
    realizationToSensitivityCaseLabelMapAtom,
    tableNamesAtom,
} from "./derivedAtoms";

const regularAggregatedTableDataQueriesAtom = atomWithQueries((get) => {
    const resultName = get(resultNameAtom);

    const resultNames: string[] = [];
    if (resultName !== null) {
        resultNames.push(resultName);
    }

    const groupByIndices = get(groupByIndicesAtom);
    const tableNames = get(tableNamesAtom);
    const indicesWithValues = get(indicesWithValuesAtom);
    const ensembleIdentsWithRealizations = get(ensembleIdentsWithRealizationsAtom);
    const areSelectedTablesComparable = get(areSelectedTablesComparableAtom);
    const areTableDefinitionSelectionsValid = get(areTableDefinitionSelectionsValidAtom);
    const ensembleSet = get(EnsembleSetAtom);

    const enableQueries = areSelectedTablesComparable && areTableDefinitionSelectionsValid;

    return makeAggregatedPerRealizationTableDataQueryOptions(
        ensembleIdentsWithRealizations,
        tableNames,
        resultNames,
        groupByIndices,
        indicesWithValues,
        enableQueries,
        makeDistinguishableEnsembleDisplayNameFunc(ensembleSet),
    );
});

const deltaAggregatedTableDataQueriesAtom = atomWithQueries((get) => {
    const resultName = get(resultNameAtom);

    const resultNames: string[] = [];
    if (resultName !== null) {
        resultNames.push(resultName);
    }

    const groupByIndices = get(groupByIndicesAtom);
    const tableNames = get(tableNamesAtom);
    const indicesWithValues = get(indicesWithValuesAtom);
    const deltaEnsembleIdentsWithRealizations = get(deltaEnsembleIdentsWithRealizationsAtom);
    const areSelectedTablesComparable = get(areSelectedTablesComparableAtom);
    const areTableDefinitionSelectionsValid = get(areTableDefinitionSelectionsValidAtom);
    const ensembleSet = get(EnsembleSetAtom);

    const enableQueries = areSelectedTablesComparable && areTableDefinitionSelectionsValid;

    return makeAggregatedPerRealizationDeltaTableDataQueryOptions(
        deltaEnsembleIdentsWithRealizations,
        tableNames,
        resultNames,
        groupByIndices,
        indicesWithValues,
        enableQueries,
        makeDistinguishableEnsembleDisplayNameFunc(ensembleSet),
    );
});

/**
 * Merged per-realization table data for both regular and delta ensembles. Delta ensembles carry
 * the client-side computed difference (comparison − reference).
 */
export const aggregatedTableDataQueriesAtom = atom((get) => {
    const regular = get(regularAggregatedTableDataQueriesAtom);
    const delta = get(deltaAggregatedTableDataQueriesAtom);
    const realizationToSensitivityCaseLabel = get(realizationToSensitivityCaseLabelMapAtom);

    // Disabled queries keep their cached results and errors, which must not be shown for an invalid selection
    // (e.g. one ensemble of several removed from the session)
    if (!get(areSelectedTablesComparableAtom) || !get(areTableDefinitionSelectionsValidAtom)) {
        return {
            tablesData: [],
            isFetching: false,
            allQueriesFailed: false,
            errors: [],
            queryResults: [],
            warnings: [],
            droppedFluidSelections: [],
            unmatchedRows: [],
            numDroppedSensitivityRows: 0,
        };
    }

    const { tablesData: regularTablesData, numDroppedRows: numDroppedSensitivityRows } =
        realizationToSensitivityCaseLabel
            ? addSensitivityColumnToTablesData(regular.tablesData, realizationToSensitivityCaseLabel)
            : { tablesData: regular.tablesData, numDroppedRows: 0 };

    const tablesData = [...regularTablesData, ...delta.tablesData];

    return {
        tablesData,
        isFetching: regular.isFetching || delta.isFetching,
        // Only surface an "all failed" state when there is genuinely no data to show.
        allQueriesFailed: (regular.allQueriesFailed || delta.allQueriesFailed) && tablesData.length === 0,
        errors: [...regular.errors, ...delta.errors],
        queryResults: [...regular.queryResults, ...delta.queryResults],
        warnings: [...regular.warnings, ...delta.warnings],
        droppedFluidSelections: delta.droppedFluidSelections,
        unmatchedRows: delta.unmatchedRows,
        numDroppedSensitivityRows,
    };
});
