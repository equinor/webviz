import type { Grid3dInfo_api } from "@api";

import { TimeType } from "../../settings/implementations/TimeTypeSetting";

import { classifyTimes, getSelectedTimeOrInterval, type TimeInfo } from "./timeSelectionFunctions";

export function isoDateTimeToGridTime(isoDateTimeOrInterval: string): string {
    return isoDateTimeOrInterval
        .split("/")
        .map((part) => part.split("T")[0])
        .join("/");
}

/**
 * Split the time values available for a grid property into static, time points and precomputed intervals.
 */
export function makeGridPropertyTimeInfo(
    gridModelInfoArr: Grid3dInfo_api[] | null,
    gridName: string | null,
    gridAttribute: string | null,
): TimeInfo {
    if (!gridModelInfoArr || !gridName || !gridAttribute) {
        return classifyTimes([]);
    }

    const propertyInfoArr = gridModelInfoArr.find((info) => info.grid_name === gridName)?.property_info_arr ?? [];

    return classifyTimes(
        propertyInfoArr
            .filter((property) => property.property_name === gridAttribute)
            .map((property) => property.iso_date_or_interval ?? null),
    );
}

/**
 * Whether the value setting that the selected time type uses has a value.
 */
export function isGridTimeSelectionValid(
    timeType: TimeType | null,
    timePoint: string | null,
    timeInterval: string | null,
    timePointPair: [string, string] | null,
): boolean {
    switch (timeType) {
        case TimeType.NO_TIME:
            return true;
        case TimeType.TIME_POINT:
            return timePoint !== null;
        case TimeType.INTERVAL:
            return timeInterval !== null;
        case TimeType.COMPUTED_INTERVAL:
            return timePointPair !== null;
        default:
            return false;
    }
}

/**
 * The time or interval to fetch a single grid property for, in the grid's own format - null when it has no time.
 */
export function getGridTimeOrIntervalStr(
    timeType: TimeType | null,
    timePoint: string | null,
    timeInterval: string | null,
): string | null {
    const selected = getSelectedTimeOrInterval({ timeType, timePoint, timeInterval });
    return selected === null ? null : isoDateTimeToGridTime(selected);
}
