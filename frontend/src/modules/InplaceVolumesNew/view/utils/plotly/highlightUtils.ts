import { formatRgb, parse } from "culori";
import type { PlotData } from "plotly.js";

/** Opacity of everything that is not the highlighted realization, while one is highlighted. */
export const DIMMED_OPACITY = 0.6;
/** Same size as the statistical markers */
export const HIGHLIGHTED_MARKER_SIZE = 10;

export function withOpacity(color: string, opacity: number): string {
    const parsed = parse(color);
    if (!parsed) {
        return color;
    }
    parsed.alpha = opacity;
    return formatRgb(parsed);
}

/** Values belonging to the highlighted realization, as a realization can have several rows. */
export function getHighlightedValues(
    values: number[],
    realizations: number[],
    highlightedRealization: number | null,
): number[] {
    if (highlightedRealization === null) {
        return [];
    }
    return values.filter((value, i) => realizations[i] === highlightedRealization && Number.isFinite(value));
}

/** Indices of the rows belonging to the highlighted realization. */
export function getHighlightedIndices(realizations: number[], highlightedRealization: number | null): number[] {
    if (highlightedRealization === null) {
        return [];
    }
    return realizations.flatMap((realization, i) => (realization === highlightedRealization ? [i] : []));
}

/**
 * Highlights the highlighted realization's points of a trace showing realization points, and keeps the others as is.
 */
export function highlightPointsOfTrace(
    trace: Partial<PlotData>,
    realizations: number[],
    highlightedRealization: number | null,
    color: string,
): void {
    const indices = getHighlightedIndices(realizations, highlightedRealization);
    if (indices.length === 0) {
        return;
    }
    Object.assign(trace, {
        selectedpoints: indices,
        selected: { marker: { color, size: 9, opacity: 1 } },
        unselected: { marker: { opacity: DIMMED_OPACITY } },
    });
}

/** Marker in the style of the statistical markers, for the highlighted realization. */
export function makeHighlightMarkerTrace(options: {
    title: string;
    color: string;
    realization: number;
    x: number[];
    y: (number | string)[];
}): Partial<PlotData> {
    const { title, color, realization, x, y } = options;
    return {
        x,
        y,
        type: "scatter",
        mode: "markers",
        marker: { color, size: HIGHLIGHTED_MARKER_SIZE, symbol: "x", line: { color, width: 3 } },
        showlegend: false,
        name: `Realization ${realization}`,
        hovertemplate: `<b>${title}</b><br><b>Realization ${realization}</b><br>Value: %{x}<extra></extra>`,
    };
}
