import type { PlotData } from "@webviz/well-completions-plot";
import { atom } from "jotai";

import { ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";
import { DataLoadingStatus } from "@modules/WellCompletions/typesAndEnums";
import { WellCompletionsDataAccessor } from "@modules/WellCompletions/utils/wellCompletionsDataAccessor";

import {
    selectedStratigraphyColorSetAtom,
    wellExclusionTextAtom,
    wellSearchTextAtom,
    isZeroCompletionsHiddenAtom,
    sortWellsByAtom,
    wellSortDirectionAtom,
    isTimeAggregationEnabledAtom,
    timeAggregationFunctionAtom,
} from "./baseAtoms";
import {
    effectiveCompletionDateIndexAtom,
    effectiveRealizationAtom,
    selectedCompletionDateIndexRangeAtom,
    selectedEnsembleIdentAtom,
} from "./persistableFixableAtoms";
import { wellCompletionsQueryAtom } from "./queryAtoms";

export const availableRealizationsAtom = atom<number[]>((get) => {
    const selectedEnsembleIdent = get(selectedEnsembleIdentAtom).value;
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

    const validRealizationNumbers = selectedEnsembleIdent
        ? [...validEnsembleRealizationsFunction(selectedEnsembleIdent)]
        : [];
    return validRealizationNumbers;
});

export const dataLoadingStatusAtom = atom<DataLoadingStatus>((get) => {
    const wellCompletionsQuery = get(wellCompletionsQueryAtom);

    // The effective atoms are the ones read by the query and the plot data, including dashboard controlled values
    const isSelectionLoading =
        get(effectiveRealizationAtom).isLoading ||
        get(effectiveCompletionDateIndexAtom).isLoading ||
        get(selectedCompletionDateIndexRangeAtom).isLoading;

    if (wellCompletionsQuery.isFetching || isSelectionLoading) {
        return DataLoadingStatus.LOADING;
    } else if (wellCompletionsQuery.isError && wellCompletionsQuery.isEnabled) {
        // A disabled query's cached error belongs to a selection that may no longer be valid
        return DataLoadingStatus.ERROR;
    }
    return DataLoadingStatus.IDLE;
});

export const wellCompletionsDataAccessorAtom = atom<WellCompletionsDataAccessor | null>((get) => {
    const wellCompletionsQuery = get(wellCompletionsQueryAtom);
    const selectedStratigraphyColorSet = get(selectedStratigraphyColorSetAtom);

    // A disabled query keeps its cached data, which may belong to a selection that is no longer valid
    // (e.g. a single realization excluded by the realization filter). Whether the query is enabled
    // already depends on the realization selection only in single-realization mode.
    if (!wellCompletionsQuery.isEnabled || !wellCompletionsQuery.data?.value || !selectedStratigraphyColorSet) {
        return null;
    }

    return new WellCompletionsDataAccessor(wellCompletionsQuery.data.value, selectedStratigraphyColorSet);
});

export const sortedCompletionDatesAtom = atom<string[] | null>((get) => {
    const wellCompletionsDataAccessor = get(wellCompletionsDataAccessorAtom);
    if (!wellCompletionsDataAccessor) {
        return null;
    }
    return wellCompletionsDataAccessor.getSortedCompletionDates();
});

export const plotDataAtom = atom<PlotData | null>((get) => {
    const wellCompletionsDataAccessor = get(wellCompletionsDataAccessorAtom);

    const wellExclusionText = get(wellExclusionTextAtom);
    const wellSearchText = get(wellSearchTextAtom);
    const isZeroCompletionsHidden = get(isZeroCompletionsHiddenAtom);
    const isTimeAggregationEnabled = get(isTimeAggregationEnabledAtom);
    const timeAggregationFunction = get(timeAggregationFunctionAtom);
    const sortWellsBy = get(sortWellsByAtom);
    const wellSortDirection = get(wellSortDirectionAtom);

    const effectiveCompletionDateIndex = get(effectiveCompletionDateIndexAtom);
    const selectedCompletionDateIndexRange = get(selectedCompletionDateIndexRangeAtom);

    if (!wellCompletionsDataAccessor) {
        return null;
    }

    // An invalid selection is kept as-is (e.g. an out-of-range index or an inverted persisted range) and must not be
    // plotted
    const completionDateIndexSelection = isTimeAggregationEnabled
        ? selectedCompletionDateIndexRange
        : effectiveCompletionDateIndex;
    if (completionDateIndexSelection.value === null || !completionDateIndexSelection.isValidInContext) {
        return null;
    }

    wellCompletionsDataAccessor.setWellExclusionText(wellExclusionText);
    wellCompletionsDataAccessor.setWellSearchText(wellSearchText);
    wellCompletionsDataAccessor.setHideZeroCompletions(isZeroCompletionsHidden);
    wellCompletionsDataAccessor.setSortWellsBy(sortWellsBy);
    wellCompletionsDataAccessor.setSortDirection(wellSortDirection);

    return wellCompletionsDataAccessor.createPlotData(
        completionDateIndexSelection.value,
        isTimeAggregationEnabled ? timeAggregationFunction : null,
    );
});
