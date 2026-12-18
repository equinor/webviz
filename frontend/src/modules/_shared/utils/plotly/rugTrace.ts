import type { ScatterData } from "plotly.js";

import {
    HIGHLIGHTED_POINT_SIZE,
    HIGHLIGHTED_RUG_LINE_WIDTH,
    HIGHLIGHTED_SMALL_POINT_SIZE,
    lightenColor,
} from "./realizationHighlight";

/** Fraction of white mixed into the rug ticks of the non-highlighted realizations */
const DIMMED_RUG_LIGHTNESS = 0.6;

/**
 * Rug trace with a tick per realization at the given y. The highlighted realization's tick is larger and thicker,
 * while the others are lightened instead of made transparent.
 */
export function makeRealizationRugTrace(options: {
    values: number[];
    realizations: number[];
    color: string;
    highlightedRealization: number | null;
    y: number;
    hovertemplate: string;
}): Partial<ScatterData> & { type: "scatter" } {
    const { values, realizations, color, highlightedRealization, y, hovertemplate } = options;
    const highlightedIndex = highlightedRealization === null ? -1 : realizations.indexOf(highlightedRealization);
    const hasHighlighted = highlightedIndex !== -1;

    const sizes = new Array<number>(values.length).fill(HIGHLIGHTED_SMALL_POINT_SIZE);
    const widths = new Array<number>(values.length).fill(1);
    const colors = new Array<string>(values.length).fill(
        hasHighlighted ? lightenColor(color, DIMMED_RUG_LIGHTNESS) : color,
    );
    if (hasHighlighted) {
        sizes[highlightedIndex] = HIGHLIGHTED_POINT_SIZE;
        widths[highlightedIndex] = HIGHLIGHTED_RUG_LINE_WIDTH;
        colors[highlightedIndex] = color;
    }

    return {
        x: values,
        y: new Array(values.length).fill(y),
        type: "scatter",
        mode: "markers",
        marker: { color: colors, symbol: "line-ns-open", line: { width: widths, color: colors }, size: sizes },
        showlegend: false,
        name: "Realizations",
        customdata: realizations,
        hovertemplate,
    };
}
