import { formatRgb, parse } from "culori";
import type { BarData } from "plotly.js";

export const DIMMED_OPACITY = 0.6;
export const HIGHLIGHTED_BORDER_WIDTH = 3;

// The bins of a native histogram are drawn with marker opacity 0.8 (see makeHistogramTrace)
const HISTOGRAM_BIN_OPACITY = 0.8;

export type HistogramBins = { start: number; size: number };

/** Moves the item at `index` last, as Plotly draws points in data order - i.e. the last one on top. */
export function moveIndexLast<T>(items: readonly T[], index: number): T[] {
    if (index < 0 || index >= items.length) return [...items];
    return [...items.slice(0, index), ...items.slice(index + 1), items[index]];
}

function applyOpacityToColor(color: string, opacity: number): string {
    const parsed = parse(color);
    if (!parsed) return color;
    parsed.alpha = opacity;
    return formatRgb(parsed);
}

/**
 * A histogram drawn as bars, to style the bin holding the highlighted realization: full opacity and a thick
 * border, while the other bins are slightly dimmed. The tooltip of that bin tells that it holds the realization.
 */
export function makeHistogramBarTraceWithHighlightedBin({
    values,
    bins,
    color,
    highlightedValue,
    highlightedRealization,
}: {
    values: number[];
    bins: HistogramBins;
    color: string;
    highlightedValue: number;
    highlightedRealization: number;
}): Partial<BarData> {
    const getBinIndex = (value: number) => (bins.size === 0 ? 0 : Math.floor((value - bins.start) / bins.size));
    const binIndices = values.map(getBinIndex);
    const firstIndex = Math.min(...binIndices);
    const lastIndex = Math.max(...binIndices);
    const counts = new Array<number>(lastIndex - firstIndex + 1).fill(0);
    for (const index of binIndices) counts[index - firstIndex]++;
    const percentages = counts.map((count) => (count / values.length) * 100);
    const highlightedBin = getBinIndex(highlightedValue) - firstIndex;

    return {
        x: percentages.map((_, binIndex) => bins.start + (binIndex + firstIndex + 0.5) * bins.size),
        y: percentages,
        width: bins.size,
        type: "bar",
        showlegend: false,
        // Opacity is applied to the fill color only, as marker opacity would also fade the border
        marker: {
            color: percentages.map((_, binIndex) =>
                applyOpacityToColor(
                    color,
                    binIndex === highlightedBin ? HISTOGRAM_BIN_OPACITY : HISTOGRAM_BIN_OPACITY * DIMMED_OPACITY,
                ),
            ),
            line: {
                color: "black",
                width: percentages.map((_, binIndex) => (binIndex === highlightedBin ? HIGHLIGHTED_BORDER_WIDTH : 1)),
            },
        },
        hovertemplate: percentages.map((percentage, binIndex) => {
            const left = bins.start + (binIndex + firstIndex) * bins.size;
            const highlightLine =
                binIndex === highlightedBin ? `<br><b>Realization ${highlightedRealization}</b> is in this bin` : "";
            return `Range: ${left.toPrecision(4)} - ${(left + bins.size).toPrecision(4)}<br>Percentage: ${percentage.toFixed(2)}%${highlightLine}<extra></extra>`;
        }),
    };
}
