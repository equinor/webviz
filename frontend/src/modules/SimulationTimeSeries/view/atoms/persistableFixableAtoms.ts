import { persistableFixableAtom } from "@framework/utils/atomUtils";

import { plotTimestampRangeUtcMsAtom } from "./derivedAtoms";
import {
    regularEnsembleHistoricalVectorDataQueriesAtom,
    vectorDataQueriesAtom,
    vectorStatisticsQueriesAtom,
} from "./queryAtoms";

export const activeTimestampUtcMsAtom = persistableFixableAtom<number | null>({
    initialValue: null,
    computeDependenciesState: ({ get }) => {
        const queries = [
            ...get(vectorDataQueriesAtom),
            ...get(vectorStatisticsQueriesAtom),
            ...get(regularEnsembleHistoricalVectorDataQueriesAtom).queryResults,
        ].filter((query) => query.isEnabled);

        if (queries.some((query) => query.isFetching)) {
            return "loading";
        }
        if (queries.length > 0 && queries.every((query) => query.isError)) {
            return "error";
        }

        return get(plotTimestampRangeUtcMsAtom) ? "loaded" : "blocked";
    },
    // No timestamp (null) is valid. A timestamp, including a dashboard time, must be within the time range of the
    // plot data. The range is not known while data is fetching, so nothing is judged then.
    isValidFunction: ({ get, value }) => {
        const range = get(plotTimestampRangeUtcMsAtom);
        return value == null || !range || (value >= range.min && value <= range.max);
    },
    // An out-of-range timestamp is cleared
    fixupFunction: ({ get, value }) => {
        const range = get(plotTimestampRangeUtcMsAtom);
        const isOutOfRange = value != null && range && (value < range.min || value > range.max);

        return isOutOfRange ? null : (value ?? null);
    },
});
