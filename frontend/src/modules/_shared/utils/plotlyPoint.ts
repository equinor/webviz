import type { PlotDatum, PlotHoverEvent } from "plotly.js";

export function getNumericPlotlyPointX(point: Pick<PlotDatum, "data" | "pointIndex">): number | undefined {
    if (!("x" in point.data) || !point.data.x) {
        return undefined;
    }
    const value = point.data.x[point.pointIndex];
    return typeof value === "number" ? value : undefined;
}

/**
 * Timestamp (UTC ms) of a hover on a date axis: the hovered point's x when there is one, otherwise
 * (requires layout.hoveranywhere) the cursor position mapped to axis coordinates by Plotly, floored to the
 * start of its UTC day (arbitrary sub-day cursor times would give inconsistent labels).
 */
export function getHoverTimestampUtcMs(event: PlotHoverEvent): number | undefined {
    const hoveredPoint: PlotDatum | undefined = event.points[0];
    if (hoveredPoint) {
        return getNumericPlotlyPointX(hoveredPoint);
    }

    const cursorValue = event.xvals?.[0];
    if (typeof cursorValue !== "string") {
        return undefined;
    }

    // Plotly formats date axis values as UTC "YYYY-MM-DD[ HH:MM[:SS[.fff]]]"; a date-only ISO string parses as UTC midnight
    const timestampUtcMs = Date.parse(cursorValue.slice(0, 10));
    return Number.isNaN(timestampUtcMs) ? undefined : timestampUtcMs;
}
