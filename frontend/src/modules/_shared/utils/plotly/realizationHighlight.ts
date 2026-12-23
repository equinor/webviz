import { formatRgb, interpolate, parse } from "culori";
import type { BarData, BoxData, HistogramData, ScatterData, ViolinData } from "plotly.js";

/** Opacity of everything that is not the highlighted realization, while one is highlighted. */
export const DIMMED_OPACITY = 0.6;
/** Opacity of the line traces of the realizations that are not highlighted, while one is highlighted */
export const DIMMED_TRACE_OPACITY = 0.3;
/** Fraction of white mixed into the points that are not highlighted, when lightening them instead of using opacity */
export const DIMMED_POINT_LIGHTNESS = 0.2;
/** Fraction of white mixed into the rug ticks of the non-highlighted realizations */
export const DIMMED_RUG_LIGHTNESS = 0.6;
/** Fraction of white mixed into the traces that are not highlighted, when lightening them instead of using opacity */
export const DIMMED_TRACE_LIGHTNESS = 0.5;
/** Size of a highlighted point in a scatter-like trace */
export const HIGHLIGHTED_POINT_SIZE = 14;
/** Size of a highlighted point in box, violin and rug traces, whose points are smaller */
export const HIGHLIGHTED_SMALL_POINT_SIZE = 9;
/** Line width of the highlighted realization's line trace */
export const HIGHLIGHTED_TRACE_LINE_WIDTH = 3;
/** Width of the border around a highlighted point */
export const HIGHLIGHTED_BORDER_WIDTH = 2;
/** Width of a highlighted line in a rug trace */
export const HIGHLIGHTED_RUG_LINE_WIDTH = 3;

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
 * Highlights the highlighted realization's points of a trace showing realization points: they get full opacity
 * (and optionally a color and size) while the other points are dimmed. While a realization is highlighted but not
 * in this trace (e.g. a filtered ensemble), all its points are dimmed, so traces stay consistent with each other.
 */
export function highlightPointsOfTrace(
    trace: Partial<BarData | BoxData | HistogramData | ScatterData | ViolinData>,
    realizations: readonly number[],
    highlightedRealization: number | null,
    options: { color?: string; size?: number; dimmedOpacity?: number } = {},
): void {
    const { color, size = HIGHLIGHTED_POINT_SIZE, dimmedOpacity = DIMMED_OPACITY } = options;
    if (highlightedRealization === null) {
        return;
    }
    const pointIndices = getIndicesOfHighlightedRealization(realizations, highlightedRealization);
    // An empty selection makes Plotly apply the unselected style to every point
    Object.assign(trace, {
        selectedpoints: pointIndices,
        selected: { marker: { ...(color ? { color } : {}), size, opacity: 1 } },
        unselected: { marker: { opacity: dimmedOpacity } },
    });
}

/**
 * Mixes the color with white: 0 keeps the color, 1 gives white. An alternative to opacity for dimming points, as
 * overlapping transparent points darken and can look like the highlighted one.
 */
export function lightenColor(color: string, amount: number): string {
    const parsed = parse(color);
    const white = parse("white");
    if (!parsed || !white) {
        return color;
    }
    return formatRgb(interpolate([parsed, white], "rgb")(amount));
}
