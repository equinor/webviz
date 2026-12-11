import { describe, expect, it } from "vitest";

import {
    createHistoricalVectorTrace,
    createVectorRealizationTrace,
} from "@modules/_shared/utils/vectorTraces/createVectorTracesUtils";
import { createFanchartTraces } from "@modules/_shared/utils/vectorTraces/fanchartPlotting";
import { createStatisticsTraces } from "@modules/_shared/utils/vectorTraces/statisticsPlotting";

describe("time-series spline traces", function () {
    for (const [type, expectedShape] of [
        ["scatter", "spline"],
        ["scattergl", "linear"],
    ] as const) {
        it(`uses ${expectedShape} for ${type}`, function () {
            const vector = { timestampsUtcMs: [1, 2], values: [3, 4], unit: "", isRate: false };
            const traces = [
                createHistoricalVectorTrace({ vectorHistoricalData: vector, type, lineShape: "spline" }),
                createVectorRealizationTrace({
                    vectorRealizationData: { ...vector, realization: 0 },
                    color: "red",
                    legendGroup: "g",
                    type,
                    lineShape: "spline",
                }),
                ...createFanchartTraces({
                    data: { samples: [1, 2], freeLine: { name: "mean", data: [3, 4] } },
                    hexColor: "#ff0000",
                    legendGroup: "g",
                    type,
                    lineShape: "spline",
                }),
                ...createStatisticsTraces({
                    data: { samples: [1, 2], freeLine: { name: "mean", data: [3, 4] } },
                    color: "red",
                    legendGroup: "g",
                    type,
                    lineShape: "spline",
                }),
            ];
            for (const trace of traces) {
                expect(trace.type).toBe(type);
                expect(trace.line?.shape).toBe(expectedShape);
            }
        });
    }
});

describe("getTraceLineShape", () => {
    it("rate -> vh, derived -> hv, plain -> linear, works for objects without derivedVectorInfo", async () => {
        const { getTraceLineShape } = await import("@modules/_shared/utils/vectorTraces/createVectorTracesUtils");
        const { DerivedVectorType_api } = await import("@api");
        expect(getTraceLineShape({ isRate: true })).toBe("vh");
        expect(getTraceLineShape({ isRate: false })).toBe("linear");
        expect(getTraceLineShape({ isRate: false, derivedVectorInfo: { type: DerivedVectorType_api.PER_DAY } })).toBe(
            "hv",
        );
    });
});

describe("shared legend and line traces", () => {
    it("creates legend trace and generic line trace", async () => {
        const { createLegendTrace, createLineTrace } =
            await import("@modules/_shared/utils/vectorTraces/genericTraceUtils");

        const legend = createLegendTrace({
            name: "a",
            legendGroup: "g",
            color: "red",
            lineDash: "dash",
            includeMarkers: true,
        });
        expect(legend.x).toEqual([null]);
        expect(legend.mode).toBe("lines+markers");
        expect(legend.line?.dash).toBe("dash");

        const trace = createLineTrace({
            timestampsMsUtc: [1, 2],
            values: [3, 4],
            name: "n",
            lineShape: "vh",
            lineDash: "dash",
            showLegend: false,
            lineColor: "blue",
            lineWidth: 3,
        });
        expect(trace.y).toEqual([3, 4]);
        expect(trace.line?.shape).toBe("vh");
        expect(trace.line?.dash).toBe("dash");
    });
});
