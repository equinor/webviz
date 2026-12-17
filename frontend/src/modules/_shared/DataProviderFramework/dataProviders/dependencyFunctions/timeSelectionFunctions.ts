import { sortTimeOrIntervalArray } from "@lib/utils/arrays";

import { TimeType } from "../../settings/implementations/TimeTypeSetting";

export type TimeInfo = {
    hasStatic: boolean;
    timePoints: string[];
    intervals: string[];
};

// Use date-times for shared settings, without losing survey times or changing time zones.
export function normalizeTimeOrInterval(value: string): string {
    return value
        .split("/")
        .map((part) => (part.includes("T") ? part : `${part}T00:00:00`))
        .join("/");
}

export function classifyTimes(values: (string | null)[]): TimeInfo {
    let hasStatic = false;
    const timePoints = new Set<string>();
    const intervals = new Set<string>();

    for (const value of values) {
        if (!value) {
            hasStatic = true;
        } else if (value.includes("/")) {
            intervals.add(normalizeTimeOrInterval(value));
        } else {
            timePoints.add(normalizeTimeOrInterval(value));
        }
    }

    return {
        hasStatic,
        timePoints: sortTimeOrIntervalArray(Array.from(timePoints)),
        intervals: sortTimeOrIntervalArray(Array.from(intervals)),
    };
}

export function getAvailableTimeTypes(
    timeInfo: TimeInfo,
    { supportsComputedInterval }: { supportsComputedInterval: boolean },
): TimeType[] {
    const types: TimeType[] = [];
    if (timeInfo.hasStatic) {
        types.push(TimeType.NO_TIME);
    }
    if (timeInfo.timePoints.length > 0) {
        types.push(TimeType.TIME_POINT);
    }
    if (timeInfo.intervals.length > 0) {
        types.push(TimeType.INTERVAL);
    }
    if (supportsComputedInterval && timeInfo.timePoints.length >= 2) {
        types.push(TimeType.COMPUTED_INTERVAL);
    }
    return types;
}

export function getSelectedTimeOrInterval({
    timeType,
    timePoint,
    timeInterval,
}: {
    timeType: TimeType | null;
    timePoint: string | null;
    timeInterval: string | null;
}): string | null {
    if (timeType === TimeType.TIME_POINT) {
        return timePoint;
    }
    if (timeType === TimeType.INTERVAL) {
        return timeInterval;
    }
    return null;
}
