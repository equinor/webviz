import { describe, expect, test } from "vitest";

import {
    DIMMED_OPACITY,
    getIndicesOfHighlightedRealization,
    getValuesOfHighlightedRealization,
    highlightPointsOfTrace,
    makeHistogramBarTraceWithHighlightedBin,
    moveItemAtIndexToEnd,
} from "@modules/_shared/utils/plotly/realizationHighlight";

describe("realizationHighlight", () => {
    test("moveItemAtIndexToEnd moves the item last and ignores invalid indices", () => {
        expect(moveItemAtIndexToEnd([1, 2, 3], 0)).toEqual([2, 3, 1]);
        expect(moveItemAtIndexToEnd([1, 2, 3], -1)).toEqual([1, 2, 3]);
        expect(moveItemAtIndexToEnd([1, 2, 3], 3)).toEqual([1, 2, 3]);
    });

    test("finds indices and values of the highlighted realization", () => {
        expect(getIndicesOfHighlightedRealization([1, 2, 1], 1)).toEqual([0, 2]);
        expect(getIndicesOfHighlightedRealization([1, 2], null)).toEqual([]);
        expect(getValuesOfHighlightedRealization([10, 20, NaN], [1, 2, 2], 2)).toEqual([20]);
        expect(() => getValuesOfHighlightedRealization([1], [1, 2], 1)).toThrow();
    });

    test("highlightPointsOfTrace only styles traces holding the realization", () => {
        const trace: Record<string, unknown> = {};
        highlightPointsOfTrace(trace, [1, 2], 3);
        expect(trace).toEqual({});

        highlightPointsOfTrace(trace, [1, 2], 2, { color: "red" });
        expect(trace.selectedpoints).toEqual([1]);
        expect(trace.selected).toEqual({ marker: { color: "red", size: 14, opacity: 1 } });
        expect(trace.unselected).toEqual({ marker: { opacity: DIMMED_OPACITY } });
    });

    test("histogram bars dim all bins but the highlighted one", () => {
        const trace = makeHistogramBarTraceWithHighlightedBin({
            values: [0.5, 0.6, 1.5],
            bins: { start: 0, size: 1 },
            color: "rgb(255, 0, 0)",
            highlightedValue: 1.5,
            highlightedRealization: 7,
        });
        expect(trace.y).toEqual([(2 / 3) * 100, (1 / 3) * 100]);
        const colors = (trace.marker as { color: string[] }).color;
        expect(colors[0]).not.toEqual(colors[1]);
        expect((trace.marker as { line: { width: number[] } }).line.width).toEqual([1, 3]);
        expect((trace.hovertemplate as string[])[1]).toContain("Realization 7");
        expect((trace.hovertemplate as string[])[0]).not.toContain("Realization 7");
    });

    test("histogram bars handle empty and non-finite values", () => {
        const base = { bins: { start: 0, size: 1 }, color: "rgb(255, 0, 0)", highlightedRealization: 7 };
        expect(makeHistogramBarTraceWithHighlightedBin({ ...base, values: [], highlightedValue: null }).y).toEqual([]);
        expect(
            makeHistogramBarTraceWithHighlightedBin({ ...base, values: [NaN, Infinity], highlightedValue: null }).x,
        ).toEqual([]);

        const trace = makeHistogramBarTraceWithHighlightedBin({
            ...base,
            values: [0.5, NaN, 1.5],
            highlightedValue: NaN,
        });
        expect(trace.y).toEqual([50, 50]);
        const colors = (trace.marker as { color: string[] }).color;
        expect(colors[0]).toEqual(colors[1]);
    });

    test("histogram bars of a single bin get the bin size as width", () => {
        const base = { color: "rgb(255, 0, 0)", values: [0.5, 0.6], highlightedValue: 0.5, highlightedRealization: 7 };
        const trace = makeHistogramBarTraceWithHighlightedBin({ ...base, bins: { start: 0, size: 2 } });
        expect(trace.x).toEqual([1, 3]);
        expect(trace.y).toEqual([100, 0]);

        const zeroSized = makeHistogramBarTraceWithHighlightedBin({ ...base, bins: { start: 0.5, size: 0 } });
        expect(zeroSized.y).toEqual([100]);
        expect(zeroSized.width).toBe(1);
    });

    test("histogram bars put values on a decimal bin edge in the upper bin", () => {
        const trace = makeHistogramBarTraceWithHighlightedBin({
            values: [0.3, 0.31],
            bins: { start: 0, size: 0.1 },
            color: "rgb(255, 0, 0)",
            highlightedValue: 0.3,
            highlightedRealization: 7,
        });
        expect(trace.y).toEqual([100, 0]);
        expect((trace.marker as { line: { width: number[] } }).line.width).toEqual([3, 1]);
    });

    test("histogram bars handle a large number of values", () => {
        const values = Array.from({ length: 200_000 }, (_, i) => (i % 10) + 0.5);
        const trace = makeHistogramBarTraceWithHighlightedBin({
            values,
            bins: { start: 0, size: 1 },
            color: "rgb(255, 0, 0)",
            highlightedValue: null,
            highlightedRealization: 7,
        });
        expect(trace.y).toEqual(new Array(10).fill(10));
    });

    test("histogram hover keeps bin edges apart for large values", () => {
        const trace = makeHistogramBarTraceWithHighlightedBin({
            values: [10000.5],
            bins: { start: 10000, size: 1 },
            color: "rgb(255, 0, 0)",
            highlightedValue: null,
            highlightedRealization: 7,
        });
        expect((trace.hovertemplate as string[])[0]).toContain("Range: 10000.0 - 10001.0");
    });
});
