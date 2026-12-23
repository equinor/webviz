/** Returns the timestamp, or null when it is outside the range. It is not judged while the range is unknown. */
export function nullifyTimestampOutsideRange(
    timestampUtcMs: number | null,
    range: { min: number; max: number } | null,
): number | null {
    if (timestampUtcMs === null || !range) {
        return timestampUtcMs;
    }

    return timestampUtcMs < range.min || timestampUtcMs > range.max ? null : timestampUtcMs;
}
