import { atom } from "jotai";

import { EnsembleSetAtom, ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";
import { getSelectionForOfferedIndexColumns } from "@modules/_shared/InplaceVolumes/indexWithValuesUtils";
import type {
    SensitivityCaseIdent,
    SensitivityMode,
    SensitivitySelection,
} from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { getSensitivityCaseIdents, resolveSensitivityMode } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { TableDefinitionsAccessor } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import { PlotType } from "@modules/InplaceVolumesNew/typesAndEnums";

import { selectedIndexValueCriteriaAtom, selectedPlotTypeAtom } from "./baseAtoms";
import {
    selectedColorByAtom,
    selectedEnsembleIdentsAtom,
    selectedResultNameAtom,
    selectedIndicesWithValuesAtom,
    selectedSelectorColumnAtom,
    selectedSensitivityCasesAtom,
    selectedSubplotByAtom,
    selectedTableNamesAtom,
} from "./persistableFixableAtoms";
import { tableDefinitionsQueryAtom } from "./queryAtoms";

/** Valid realizations (after the realization filter) of all selected ensembles, sorted. */
export const validRealizationNumbersAtom = atom<number[]>((get) => {
    const selectedEnsembleIdents = get(selectedEnsembleIdentsAtom).value;
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

    const realizationSet = new Set<number>();
    for (const ensembleIdent of selectedEnsembleIdents) {
        for (const realization of validEnsembleRealizationsFunction(ensembleIdent)) {
            realizationSet.add(realization);
        }
    }
    return Array.from(realizationSet).sort((a, b) => a - b);
});

export const sensitivityModeAtom = atom<SensitivityMode>((get) => {
    return resolveSensitivityMode(get(EnsembleSetAtom), get(selectedEnsembleIdentsAtom).value);
});

export const availableSensitivityCasesAtom = atom<SensitivityCaseIdent[]>((get) => {
    const sensitivityMode = get(sensitivityModeAtom);
    return sensitivityMode.kind === "active" ? getSensitivityCaseIdents(sensitivityMode.sensitivities) : [];
});

export const isSensitivityEnsembleSelectionBlockedAtom = atom<boolean>((get) => {
    return get(sensitivityModeAtom).kind === "blocked";
});

export const sensitivitySelectionAtom = atom<SensitivitySelection | null>((get) => {
    const sensitivityMode = get(sensitivityModeAtom);
    if (sensitivityMode.kind !== "active") {
        return null;
    }
    return {
        ensembleIdent: sensitivityMode.ensemble.getIdent(),
        selectedCases: get(selectedSensitivityCasesAtom).value,
    };
});

export const tableDefinitionsAccessorAtom = atom<TableDefinitionsAccessor>((get) => {
    const selectedTableNames = get(selectedTableNamesAtom);
    const tableDefinitions = get(tableDefinitionsQueryAtom);
    const selectedIndexValueCriteria = get(selectedIndexValueCriteriaAtom);

    return new TableDefinitionsAccessor(
        tableDefinitions.isLoading ? [] : tableDefinitions.data,
        selectedTableNames.value,
        selectedIndexValueCriteria,
    );
});

// The index-value selection without entries for columns that are not offered - what is validated against and queried
export const offeredSelectedIndicesWithValuesAtom = atom((get) => {
    return getSelectionForOfferedIndexColumns(
        get(selectedIndicesWithValuesAtom).value,
        get(tableDefinitionsAccessorAtom).getCommonIndicesWithValues(),
    );
});

// False when the selected ensembles offer no table sources (none at all, or none in common). The selected table names
// are retained when they become unavailable, so they cannot tell this.
export const areTableNamesAvailableAtom = atom<boolean>((get) => {
    if (get(tableDefinitionsQueryAtom).isLoading) {
        return true;
    }
    return get(tableDefinitionsAccessorAtom).getTableNamesIntersection().length > 0;
});

export const areTableDefinitionSelectionsValidAtom = atom<boolean>((get) => {
    const tableDefinitionsAccessor = get(tableDefinitionsAccessorAtom);
    const selectedEnsembleIdents = get(selectedEnsembleIdentsAtom);
    const selectedTableNames = get(selectedTableNamesAtom);
    const selectedResultName = get(selectedResultNameAtom);

    const tableDefinitionsQuery = get(tableDefinitionsQueryAtom);

    if (tableDefinitionsQuery.isLoading) {
        return false;
    }

    if (get(isSensitivityEnsembleSelectionBlockedAtom)) {
        return false;
    }

    if (get(sensitivityModeAtom).kind === "active" && !get(selectedSensitivityCasesAtom).isValidInContext) {
        return false;
    }

    // Disabled definition queries keep their cached results, so the accessor can still have the ensembles of a
    // selection that is no longer valid (e.g. after one of them was removed from the session)
    if (
        !selectedEnsembleIdents.isValidInContext ||
        !tableDefinitionsAccessor.hasEnsembleIdents(selectedEnsembleIdents.value)
    ) {
        return false;
    }

    if (!tableDefinitionsAccessor.hasTableNames(selectedTableNames.value)) {
        return false;
    }

    if (!selectedResultName.value || !tableDefinitionsAccessor.hasResultName(selectedResultName.value)) {
        return false;
    }

    // The atom's own validity, which also requires every offered index column to be covered - entries for columns
    // that are not offered are ignored, as nothing could repair them
    if (!get(selectedIndicesWithValuesAtom).isValidInContext) {
        return false;
    }

    // A retained subplot column may be missing from the current tables (e.g. REGION), and would then
    // be neither fetched as a group-by column nor found by the plot builder
    if (!get(selectedSubplotByAtom).isValidInContext) {
        return false;
    }

    // Likewise for the color-by column, which the plot data builder requires to exist in the table
    if (!get(selectedColorByAtom).isValidInContext) {
        return false;
    }

    // The selector column is only used (and its control only shown) for bar plots
    if (get(selectedPlotTypeAtom) === PlotType.BAR && !get(selectedSelectorColumnAtom).isValidInContext) {
        return false;
    }

    return true;
});

export const areSelectedTablesComparableAtom = atom<boolean>((get) => {
    const tableDefinitionsAccessor = get(tableDefinitionsAccessorAtom);
    return tableDefinitionsAccessor.getAreTablesComparable();
});
