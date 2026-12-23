import { describe, expect, test } from "vitest";

import {
    DIMMED_OPACITY,
    getIndicesOfHighlightedRealization,
    highlightPointsOfTrace,
    lightenColor,
    moveItemAtIndexToEnd,
} from "@modules/_shared/utils/plotly/realizationHighlight";

describe("realizationHighlight", () => {
    test("moveItemAtIndexToEnd moves the item last and ignores invalid indices", () => {
        expect(moveItemAtIndexToEnd([1, 2, 3], 0)).toEqual([2, 3, 1]);
        expect(moveItemAtIndexToEnd([1, 2, 3], -1)).toEqual([1, 2, 3]);
        expect(moveItemAtIndexToEnd([1, 2, 3], 3)).toEqual([1, 2, 3]);
    });

    test("finds indices of the highlighted realization", () => {
        expect(getIndicesOfHighlightedRealization([1, 2, 1], 1)).toEqual([0, 2]);
        expect(getIndicesOfHighlightedRealization([1, 2], null)).toEqual([]);
    });

    test("highlightPointsOfTrace dims all points when the realization is not in the trace, and ignores no highlight", () => {
        const untouched: Record<string, unknown> = {};
        highlightPointsOfTrace(untouched, [1, 2], null);
        expect(untouched).toEqual({});

        const dimmed: Record<string, unknown> = {};
        highlightPointsOfTrace(dimmed, [1, 2], 3);
        expect(dimmed.selectedpoints).toEqual([]);
        expect(dimmed.unselected).toEqual({ marker: { opacity: DIMMED_OPACITY } });

        const trace: Record<string, unknown> = {};
        highlightPointsOfTrace(trace, [1, 2], 2, { color: "red" });
        expect(trace.selectedpoints).toEqual([1]);
        expect(trace.selected).toEqual({ marker: { color: "red", size: 14, opacity: 1 } });
        expect(trace.unselected).toEqual({ marker: { opacity: DIMMED_OPACITY } });
    });

    test("lightenColor mixes with white and keeps unparsable colors", () => {
        expect(lightenColor("rgb(0, 0, 0)", 0)).toBe("rgb(0, 0, 0)");
        expect(lightenColor("rgb(0, 0, 0)", 1)).toBe("rgb(255, 255, 255)");
        expect(lightenColor("not-a-color", 0.5)).toBe("not-a-color");
    });
});
