import { atom } from "jotai";

import {
    historicalVectorDataQueryAtom,
    statisticalVectorSensitivityDataQueryAtom,
    vectorDataQueryAtom,
} from "./queryAtoms";

export const isAnyQueryFetchingAtom = atom((get) => {
    const vectorDataQuery = get(vectorDataQueryAtom);
    const statisticalVectorSensitivityDataQuery = get(statisticalVectorSensitivityDataQueryAtom);
    const historicalVectorDataQuery = get(historicalVectorDataQueryAtom);

    return (
        vectorDataQuery.isFetching ||
        statisticalVectorSensitivityDataQuery.isFetching ||
        historicalVectorDataQuery.isFetching
    );
});

/**
 * The first and last timestamp among the data of all enabled queries - realizations, statistics and
 * historical. `null` while any of them is fetching, or when they hold no timestamps.
 */
export const plotTimestampRangeUtcMsAtom = atom((get) => {
    const vectorDataQuery = get(vectorDataQueryAtom);
    const statisticsQuery = get(statisticalVectorSensitivityDataQueryAtom);
    const historicalQuery = get(historicalVectorDataQueryAtom);

    const enabledQueries = [vectorDataQuery, statisticsQuery, historicalQuery].filter((query) => query.isEnabled);
    if (enabledQueries.some((query) => query.isFetching)) {
        return null;
    }

    const timestampArrays: number[][] = [];
    if (vectorDataQuery.isEnabled) {
        timestampArrays.push(...(vectorDataQuery.data?.value ?? []).map((vec) => vec.timestampsUtcMs));
    }
    if (statisticsQuery.isEnabled) {
        timestampArrays.push(...(statisticsQuery.data?.value ?? []).map((vec) => vec.timestampsUtcMs));
    }
    if (historicalQuery.isEnabled && historicalQuery.data) {
        timestampArrays.push(historicalQuery.data.timestampsUtcMs);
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
