import type { PlotHoverEvent } from "plotly.js";
import { describe, expect, it } from "vitest";

import { getHoverTimestampUtcMs, getNumericPlotlyPointX } from "@modules/_shared/utils/plotlyPoint";

function makeHoverEvent(points: unknown[], xvals: unknown[]): PlotHoverEvent {
    return { points, xvals } as unknown as PlotHoverEvent;
}

describe("getHoverTimestampUtcMs", function () {
    it("prefers the hovered point over the cursor position", function () {
        const point = { data: { type: "scatter", x: [10, 20] }, pointIndex: 1 };
        expect(getHoverTimestampUtcMs(makeHoverEvent([point], ["2020-01-25 13:00"]))).toBe(20);
    });

    it("maps the cursor position to the start of its UTC day when no point is hovered", function () {
        const expectedDayStartUtcMs = Date.UTC(2020, 0, 6);
        expect(getHoverTimestampUtcMs(makeHoverEvent([], ["2020-01-06 09:37:30.5"]))).toBe(expectedDayStartUtcMs);
        expect(getHoverTimestampUtcMs(makeHoverEvent([], ["2020-01-06 13:00"]))).toBe(expectedDayStartUtcMs);
        expect(getHoverTimestampUtcMs(makeHoverEvent([], ["2020-01-06"]))).toBe(expectedDayStartUtcMs);
    });

    it("returns undefined when the cursor value is missing or not a date string", function () {
        expect(getHoverTimestampUtcMs(makeHoverEvent([], []))).toBeUndefined();
        expect(getHoverTimestampUtcMs(makeHoverEvent([], [42]))).toBeUndefined();
        expect(getHoverTimestampUtcMs(makeHoverEvent([], ["not a date"]))).toBeUndefined();
    });
});

describe("getNumericPlotlyPointX", function () {
    it("reads numeric values from arrays and typed arrays", function () {
        expect(getNumericPlotlyPointX({ data: { type: "scatter", x: [1, 2] }, pointIndex: 1 })).toBe(2);
        expect(getNumericPlotlyPointX({ data: { type: "scatter", x: new Float64Array([3]) }, pointIndex: 0 })).toBe(3);
    });

    it("ignores traces without x values and nonnumeric or missing points", function () {
        expect(getNumericPlotlyPointX({ data: { type: "pie", values: [1] }, pointIndex: 0 })).toBeUndefined();
        expect(getNumericPlotlyPointX({ data: { type: "scatter", x: ["date"] }, pointIndex: 0 })).toBeUndefined();
        expect(getNumericPlotlyPointX({ data: { type: "scatter", x: [1] }, pointIndex: 1 })).toBeUndefined();
    });
});
