import { atom } from "jotai";

import type { DeltaEnsemble } from "@framework/DeltaEnsemble";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { RegularEnsemble } from "@framework/RegularEnsemble";
import { isQueryLoading } from "@framework/utils/queryUtils";

import { createLoadedVectorSpecificationAndDataArray } from "../utils/vectorSpecificationsAndQueriesUtils";

import { selectedEnsembleIdentsAtom, showHistoricalAtom, vectorSpecificationsAtom } from "./baseAtoms";
import {
    regularEnsembleHistoricalVectorDataQueriesAtom,
    vectorDataQueriesAtom,
    vectorObservationsQueriesAtom,
    vectorStatisticsQueriesAtom,
} from "./queryAtoms";

export const selectedEnsemblesAtom = atom<(RegularEnsemble | DeltaEnsemble)[]>((get) => {
    const ensembleSet = get(EnsembleSetAtom);
    const selectedEnsembleIdents = get(selectedEnsembleIdentsAtom) ?? [];

    const ensembles: (RegularEnsemble | DeltaEnsemble)[] = [];
    for (const ensembleIdent of selectedEnsembleIdents) {
        const ensemble = ensembleSet.findEnsemble(ensembleIdent);
        if (ensemble) {
            ensembles.push(ensemble);
        }
    }
    return ensembles;
});

export const queryIsFetchingAtom = atom((get) => {
    const vectorDataQueries = get(vectorDataQueriesAtom);
    const vectorStatisticsQueries = get(vectorStatisticsQueriesAtom);
    const historicalVectorDataQueries = get(regularEnsembleHistoricalVectorDataQueriesAtom);
    const vectorObservationsQueries = get(vectorObservationsQueriesAtom);

    const vectorDataIsFetching = vectorDataQueries.some(isQueryLoading);
    const vectorStatisticsIsFetching = vectorStatisticsQueries.some(isQueryLoading);
    const historicalVectorDataIsFetching = historicalVectorDataQueries.isFetching;
    const vectorObservationsIsFetching = vectorObservationsQueries.isFetching;

    const isFetching =
        vectorDataIsFetching ||
        vectorStatisticsIsFetching ||
        historicalVectorDataIsFetching ||
        vectorObservationsIsFetching;

    return isFetching;
});

export const realizationsQueryHasErrorAtom = atom((get) => {
    const vectorDataQueries = get(vectorDataQueriesAtom);

    return vectorDataQueries.some((query) => query.isError);
});

export const statisticsQueryHasErrorAtom = atom((get) => {
    const vectorStatisticsQueries = get(vectorStatisticsQueriesAtom);

    return vectorStatisticsQueries.some((query) => query.isError);
});

export const loadedVectorSpecificationsAndRealizationDataAtom = atom((get) => {
    const vectorDataQueries = get(vectorDataQueriesAtom);
    const vectorSpecifications = get(vectorSpecificationsAtom);

    return createLoadedVectorSpecificationAndDataArray(vectorSpecifications, vectorDataQueries);
});

export const loadedVectorSpecificationsAndStatisticsDataAtom = atom((get) => {
    const vectorStatisticsQueries = get(vectorStatisticsQueriesAtom);
    const vectorSpecifications = get(vectorSpecificationsAtom);

    return createLoadedVectorSpecificationAndDataArray(vectorSpecifications, vectorStatisticsQueries);
});

export const loadedVectorSpecificationsAndObservationDataAtom = atom((get) => {
    const vectorObservationsQueries = get(vectorObservationsQueriesAtom);

    // The observations data queries is combined result, where data array only contains fetched data
    const loadedVectorSpecificationsAndObservationData = Array.from(
        vectorObservationsQueries.ensembleVectorObservationDataMap.values(),
    ).flatMap((ensemble) => ensemble.vectorsObservationData);

    return loadedVectorSpecificationsAndObservationData;
});

export const loadedRegularEnsembleVectorSpecificationsAndHistoricalDataAtom = atom((get) => {
    const regularEnsembleHistoricalVectorDataQueries = get(regularEnsembleHistoricalVectorDataQueriesAtom);

    // Historical data queries is combined result, where data array only contains fetched data
    return regularEnsembleHistoricalVectorDataQueries.vectorsWithHistoricalData;
});

/**
 * The first and last timestamp among the loaded realization, statistics and (shown) historical data.
 * `null` while any query is fetching, or when no timestamps are loaded.
 */
export const plotTimestampRangeUtcMsAtom = atom((get) => {
    if (get(queryIsFetchingAtom)) {
        return null;
    }

    const timestampArrays: number[][] = [];
    for (const { data } of get(loadedVectorSpecificationsAndRealizationDataAtom)) {
        timestampArrays.push(...data.map((vec) => vec.timestampsUtcMs));
    }
    for (const { data } of get(loadedVectorSpecificationsAndStatisticsDataAtom)) {
        timestampArrays.push(data.timestampsUtcMs);
    }
    if (get(showHistoricalAtom)) {
        for (const { data } of get(loadedRegularEnsembleVectorSpecificationsAndHistoricalDataAtom)) {
            timestampArrays.push(data.timestampsUtcMs);
        }
    }

    // Timestamps are sorted ascending, so only the first and last of each array are needed
    let min = Infinity;
    let max = -Infinity;
    for (const timestampsUtcMs of timestampArrays) {
        if (timestampsUtcMs.length === 0) continue;
        min = Math.min(min, timestampsUtcMs[0]);
        max = Math.max(max, timestampsUtcMs[timestampsUtcMs.length - 1]);
    }

    return Number.isFinite(min) ? { min, max } : null;
});
