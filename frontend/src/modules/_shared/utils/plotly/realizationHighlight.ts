import { formatRgb, parse } from "culori";
import type { BarData, BoxData, HistogramData, ScatterData, ViolinData } from "plotly.js";

/** Tolerance for floating-point roundoff when assigning values to bins */
const BIN_INDEX_EPSILON = 1e-9;
/** Significant digits of the bin edges shown in the hover, within these limits */
const MIN_BIN_EDGE_PRECISION = 4;
const MAX_BIN_EDGE_PRECISION = 15;
/** Bar width when all values are equal and the bins have no size */
const HISTOGRAM_ZERO_BIN_SIZE_WIDTH = 1;

/** Opacity of everything that is not the highlighted realization, while one is highlighted. */
export const DIMMED_OPACITY = 0.6;
export const HIGHLIGHTED_BORDER_WIDTH = 3;
/** Size of the cross marking the highlighted value, the same as the statistical markers */
export const HIGHLIGHTED_CROSS_MARKER_SIZE = 10;
/** Size of a highlighted point in a scatter-like trace */
export const HIGHLIGHTED_POINT_SIZE = 14;
/** Size of a highlighted point in box, violin and rug traces, whose points are smaller */
export const HIGHLIGHTED_SMALL_POINT_SIZE = 9;

/** Fill opacity of histogram bins, and of the highlighted bin */
export const HISTOGRAM_BIN_OPACITY = 0.7;

/** Fill opacity of the other bins while a realization is highlighted */
export const HISTOGRAM_DIMMED_BIN_OPACITY = 0.4;

export type HistogramBins = { start: number; size: number };

export function applyOpacityToColor(color: string, opacity: number): string {
    const parsed = parse(color);
    if (!parsed) {
        return color;
    }
    parsed.alpha = opacity;
    return formatRgb(parsed);
}

/** Moves the item at `index` to the end of a new array, leaving the original unchanged.
 *
 * Plotly draws points in data order, so the last point appears on top.
 * If `index` is out of bounds, returns an unchanged copy.
 */
export function moveItemAtIndexToEnd<T>(items: readonly T[], index: number): T[] {
    if (index < 0 || index >= items.length) {
        return [...items];
    }
    return [...items.slice(0, index), ...items.slice(index + 1), items[index]];
}

/**
 * Positions in the `realizations` array (i.e. the point/row index in a trace) that hold the highlighted
 * realization, as a realization can have several rows. Empty if nothing is highlighted.
 */
export function getIndicesOfHighlightedRealization(
    realizations: readonly number[],
    highlightedRealization: number | null,
): number[] {
    if (highlightedRealization === null) {
        return [];
    }
    return realizations.flatMap((realization, i) => (realization === highlightedRealization ? [i] : []));
}

/**
 * Finite values belonging to the highlighted realization. `values[i]` must belong to `realizations[i]`.
 *
 * @throws if `values` and `realizations` differ in length
 */
export function getValuesOfHighlightedRealization(
    values: readonly number[],
    realizations: readonly number[],
    highlightedRealization: number | null,
): number[] {
    if (values.length !== realizations.length) {
        throw new Error(
            `values and realizations must have the same length (got ${values.length} and ${realizations.length})`,
        );
    }
    if (highlightedRealization === null) {
        return [];
    }
    return values.filter((value, i) => realizations[i] === highlightedRealization && Number.isFinite(value));
}

/**
 * Highlights the highlighted realization's points of a trace showing realization points: they get full opacity
 * (and optionally a color and size) while the other points are dimmed. Leaves the trace as is when the
 * realization isn't in it.
 */
export function highlightPointsOfTrace(
    trace: Partial<BarData | BoxData | HistogramData | ScatterData | ViolinData>,
    realizations: readonly number[],
    highlightedRealization: number | null,
    options: { color?: string; size?: number; dimmedOpacity?: number } = {},
): void {
    const { color, size = HIGHLIGHTED_POINT_SIZE, dimmedOpacity = DIMMED_OPACITY } = options;
    const pointIndices = getIndicesOfHighlightedRealization(realizations, highlightedRealization);
    if (pointIndices.length === 0) {
        return;
    }
    Object.assign(trace, {
        selectedpoints: pointIndices,
        selected: { marker: { ...(color ? { color } : {}), size, opacity: 1 } },
        unselected: { marker: { opacity: dimmedOpacity } },
    });
}

/** Cross marker, in the style of statistical markers, for the highlighted realization's value. */
export function makeHighlightMarkerTrace(options: {
    title: string;
    color: string;
    realization: number;
    x: number[];
    y: (number | string)[];
}): Partial<ScatterData> & { type: "scatter" } {
    const { title, color, realization, x, y } = options;
    return {
        x,
        y,
        type: "scatter",
        mode: "markers",
        marker: {
            color,
            size: HIGHLIGHTED_CROSS_MARKER_SIZE,
            symbol: "x",
            line: { color, width: HIGHLIGHTED_BORDER_WIDTH },
        },
        showlegend: false,
        name: `Realization ${realization}`,
        hovertemplate: `<b>${title}</b><br><b>Realization ${realization}</b><br>Value: %{x}<extra></extra>`,
    };
}

/** Formats a bin edge with enough significant digits to tell it from the neighbouring edges */
function formatBinEdge(edge: number, binSize: number): string {
    if (edge === 0 || binSize <= 0) {
        return edge.toPrecision(MIN_BIN_EDGE_PRECISION);
    }
    const digitsAboveBinSize = Math.floor(Math.log10(Math.abs(edge))) - Math.floor(Math.log10(binSize)) + 2;
    return edge.toPrecision(Math.min(Math.max(digitsAboveBinSize, MIN_BIN_EDGE_PRECISION), MAX_BIN_EDGE_PRECISION));
}

/**
 * A histogram drawn as bars, to style the bin holding the highlighted realization: full opacity and a thick
 * border, while the other bins are dimmed. Passing the same `bins` to several traces makes them line up. The tooltip
 * of the highlighted bin tells that it holds the realization.
 *
 * `highlightedValue` is null if the trace doesn't hold the realization, which dims no bin.
 */
export function makeHistogramBarTraceWithHighlightedBin({
    values,
    bins,
    color,
    name,
    highlightedValue,
    highlightedRealization,
}: {
    values: number[];
    bins: HistogramBins;
    color: string;
    name?: string;
    highlightedValue: number | null;
    highlightedRealization: number;
}): Partial<BarData> {
    // The epsilon keeps values on a decimal bin edge in the upper bin, e.g. (0.3 - 0) / 0.1 is 2.9999999999999996
    const getBinIndex = (value: number) =>
        bins.size === 0 ? 0 : Math.floor((value - bins.start) / bins.size + BIN_INDEX_EPSILON);
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return { type: "bar", name, showlegend: false, x: [], y: [] };
    }
    const binIndices = finiteValues.map(getBinIndex);
    const firstIndex = binIndices.reduce((min, index) => Math.min(min, index), Infinity);
    const lastIndex = binIndices.reduce((max, index) => Math.max(max, index), -Infinity);

    // Pad a lone bin with an empty one, as Plotly derives the bar width from the spacing of x
    const hasBinSize = bins.size > 0;
    const numBins = Math.max(lastIndex - firstIndex + 1, hasBinSize ? 2 : 1);
    const counts = new Array<number>(numBins).fill(0);
    for (const index of binIndices) {
        counts[index - firstIndex]++;
    }
    const percentages = counts.map((count) => (count / finiteValues.length) * 100);
    const hasHighlightedValue = highlightedValue !== null && Number.isFinite(highlightedValue);
    const highlightedBin = hasHighlightedValue ? getBinIndex(highlightedValue) - firstIndex : null;
    const isHighlighted = (binIndex: number) => binIndex === highlightedBin;

    return {
        x: percentages.map((_, binIndex) => bins.start + (binIndex + firstIndex + 0.5) * bins.size),
        y: percentages,
        type: "bar",
        // Without a bin size there is no spacing to derive the width from
        width: hasBinSize ? undefined : HISTOGRAM_ZERO_BIN_SIZE_WIDTH,
        name,
        showlegend: false,
        // Opacity is applied to the fill color only, as marker opacity would also fade the border
        marker: {
            color: percentages.map((_, binIndex) =>
                applyOpacityToColor(
                    color,
                    highlightedBin === null || isHighlighted(binIndex)
                        ? HISTOGRAM_BIN_OPACITY
                        : HISTOGRAM_DIMMED_BIN_OPACITY,
                ),
            ),
            line: {
                color: "black",
                width: percentages.map((_, binIndex) => (isHighlighted(binIndex) ? HIGHLIGHTED_BORDER_WIDTH : 1)),
            },
        },
        hovertemplate: percentages.map((percentage, binIndex) => {
            const left = bins.start + (binIndex + firstIndex) * bins.size;
            const highlightLine = isHighlighted(binIndex)
                ? `<br><b>Realization ${highlightedRealization}</b> is in this bin`
                : "";
            return `Range: ${formatBinEdge(left, bins.size)} - ${formatBinEdge(left + bins.size, bins.size)}<br>Percentage: ${percentage.toFixed(2)}%${highlightLine}<extra></extra>`;
        }),
    };
}
