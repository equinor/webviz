import { persistableFixableAtom } from "@framework/utils/atomUtils";

import {
    loadedVectorSpecificationsAndRealizationDataAtom,
    plotTimestampRangeUtcMsAtom,
    queryIsFetchingAtom,
} from "./derivedAtoms";

export const activeTimestampUtcMsAtom = persistableFixableAtom<number | null>({
    initialValue: null,
    // Without data, there is no timestamp to pick yet - settling then would keep null once the data arrives
    computeDependenciesState: ({ get }) => {
        if (get(queryIsFetchingAtom)) {
            return "loading";
        }
        return get(loadedVectorSpecificationsAndRealizationDataAtom).length > 0 ? "loaded" : "blocked";
    },
    // A timestamp, including a dashboard time, must be within the time range of the plot data. The range is
    // not known while data is fetching, so nothing is judged then.
    isValidFunction: ({ get, value }) => {
        const loadedVectorSpecificationsAndRealizationData = get(loadedVectorSpecificationsAndRealizationDataAtom);
        const isQueryFetching = get(queryIsFetchingAtom);
        const range = get(plotTimestampRangeUtcMsAtom);

        if (!isQueryFetching && value === null && loadedVectorSpecificationsAndRealizationData.length > 0) {
            return false;
        }

        return !range || (value !== null && value >= range.min && value <= range.max);
    },
    fixupFunction: ({ get, value }) => {
        const loadedVectorSpecificationsAndRealizationData = get(loadedVectorSpecificationsAndRealizationDataAtom);
        const isQueryFetching = get(queryIsFetchingAtom);
        const range = get(plotTimestampRangeUtcMsAtom);

        if (
            !isQueryFetching &&
            loadedVectorSpecificationsAndRealizationData.length > 0 &&
            (value === null || value === undefined || (range && (value < range.min || value > range.max)))
        ) {
            // Return last timestamp
            return loadedVectorSpecificationsAndRealizationData.at(0)?.data.at(0)?.timestampsUtcMs.at(-1) ?? null;
        }

        return value ?? null;
    },
});
