import { persistableFixableAtom } from "@framework/utils/atomUtils";

import { plotTimestampRangeUtcMsAtom } from "./derivedAtoms";
import { statisticalVectorSensitivityDataQueryAtom } from "./queryAtoms";

export const activeTimestampUtcMsAtom = persistableFixableAtom<number | null>({
    initialValue: null,
    // Without data, there is no timestamp to pick yet - settling then would keep null once the data arrives
    computeDependenciesState: ({ get }) => {
        const statisticalVectorSensitivityDataQuery = get(statisticalVectorSensitivityDataQueryAtom);
        if (statisticalVectorSensitivityDataQuery.isFetching) {
            return "loading";
        }
        return statisticalVectorSensitivityDataQuery.data?.value?.length ? "loaded" : "blocked";
    },
    // A timestamp, including a dashboard time, must be within the time range of the plot data. The range is
    // not known while data is fetching, so nothing is judged then.
    isValidFunction: ({ get, value }) => {
        const statisticalVectorSensitivityDataQuery = get(statisticalVectorSensitivityDataQueryAtom);
        const range = get(plotTimestampRangeUtcMsAtom);

        if (
            !statisticalVectorSensitivityDataQuery.isFetching &&
            value === null &&
            Boolean(statisticalVectorSensitivityDataQuery.data?.value?.length)
        ) {
            return false;
        }

        return !range || (value !== null && value >= range.min && value <= range.max);
    },
    fixupFunction: ({ get, value }) => {
        const statisticalVectorSensitivityDataQuery = get(statisticalVectorSensitivityDataQueryAtom);
        const range = get(plotTimestampRangeUtcMsAtom);

        if (
            !statisticalVectorSensitivityDataQuery.isFetching &&
            Boolean(statisticalVectorSensitivityDataQuery.data?.value?.length) &&
            (value === null || value === undefined || (range && (value < range.min || value > range.max)))
        ) {
            // Return last timestamp
            return statisticalVectorSensitivityDataQuery.data?.value?.at(0)?.timestampsUtcMs.slice(-1)[0] ?? null;
        }

        return value ?? null;
    },
});
