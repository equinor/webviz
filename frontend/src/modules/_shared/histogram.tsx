import type { HistogramData } from "plotly.js";
export enum HistogramType {
    Stack = "stack",
    Group = "group",
    Overlay = "overlay",
    Relative = "relative",
}
export type HistogramBins = {
    start: number;
    end: number;
    size: number;
};

/**
 * The bins of a histogram over the given values: `numBins` equally sized bins from the minimum to the
 * maximum value.
 */
export function makeHistogramBins(xValues: number[], numBins: number): HistogramBins {
    const xMin = xValues.reduce((min, v) => Math.min(min, v), Infinity);
    const xMax = xValues.reduce((max, v) => Math.max(max, v), -Infinity);
    const range = xMax - xMin;

    const binSize = range / numBins;

    // Add epsilon to ensure the last bin includes the maximum value
    // This is necessary because Plotly's histogram bins are [start, end) intervals
    // EPSILON_MULTIPLIER is set to 1e-6 to ensure the epsilon added to the bin range is a small fraction of the bin size.
    // This value is chosen to be large enough to reliably include the maximum value in the last bin, accounting for floating-point rounding errors,
    // but small enough to avoid noticeably altering the bin boundaries for typical data ranges.
    const EPSILON_MULTIPLIER = 1e-6;
    // MIN_EPSILON is set to 1e-10 as a lower bound to prevent epsilon from being zero or too small to have any effect,
    // which could occur if the bin size is extremely small. This helps maintain robustness for very small data ranges.
    const MIN_EPSILON = 1e-10;
    const epsilon = Math.max(binSize * EPSILON_MULTIPLIER, MIN_EPSILON);

    // Adjust binSize to maintain exactly numBins
    return { start: xMin, end: xMax + epsilon, size: (range + epsilon) / numBins };
}

export function makeHistogramTrace({
    xValues,
    numBins,
    color,
    showPercentageInBar,
    opacity = 0.8,
}: {
    xValues: number[];
    numBins: number;
    color: string;
    showPercentageInBar?: boolean;
    opacity?: number;
}): Partial<HistogramData> & { type: "histogram" } {
    const bins = makeHistogramBins(xValues, numBins);
    const trace: Partial<HistogramData> & { type: "histogram" } = {
        x: xValues,
        type: "histogram",

        marker: {
            color: color,
            opacity: opacity,
            line: {
                color: "black",
                width: 1,
            },
        },
        showlegend: false,

        histnorm: "percent",

        xbins: bins,

        autobinx: false,
        hovertemplate: "Range: %{x}<br>Percentage: %{y:.2f}%<extra></extra>",
    };
    if (showPercentageInBar) {
        trace.texttemplate = "%{y:.1f}%";
        trace.textposition = "outside";
    }

    return trace;
}
