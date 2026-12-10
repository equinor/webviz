import { describe, expect, test } from "vitest";

import { HistogramMode, ParameterDistributionPlotType } from "@modules/ParameterDistributions/typesAndEnums";
import type { EnsembleSetParameterArray } from "@modules/ParameterDistributions/view/utils/ensembleSetParameterArray";
import { generateTracesForParameter } from "@modules/ParameterDistributions/view/utils/plotUtils";

const parameterData = {
    ensembleParameterRealizationAndValues: [
        { ensembleDisplayName: "A", ensembleColor: "red", realizations: [1, 2, 3, 4], values: [0, 1, 2, 10] },
        { ensembleDisplayName: "B", ensembleColor: "blue", realizations: [5, 6], values: [3, 4] },
    ],
} as unknown as EnsembleSetParameterArray;

const options = (highlightedRealization: number | null, plotType: ParameterDistributionPlotType) => ({
    plotType,
    showIndividualRealizationValues: false,
    showPercentilesAndMeanLines: false,
    histogramMode: HistogramMode.STACKED,
    highlightedRealization,
});

describe("ParameterDistributions realization highlight", () => {
    test("adds a cross for the highlighted realization and dims the statistical markers", () => {
        for (const plotType of [
            ParameterDistributionPlotType.BOX_PLOT,
            ParameterDistributionPlotType.DISTRIBUTION_PLOT,
        ]) {
            const opts = { ...options(2, plotType), showPercentilesAndMeanLines: true };
            const traces = generateTracesForParameter(parameterData, opts) as any[];
            const cross = traces.filter((t) => t.marker?.symbol === "x" && t.marker.line?.width === 3);
            expect(cross).toHaveLength(1);
            expect(cross[0].x).toEqual([1]);
            const stats = traces.filter((t) => t.marker?.symbol === "x" && t.marker.line === undefined);
            expect(stats.filter((t) => t.marker.opacity === 0.6)).toHaveLength(3);
            expect(stats.filter((t) => t.marker.opacity === 1)).toHaveLength(3);
        }
    });

    test("rug marker of the highlighted realization is wider and taller", () => {
        const opts = {
            ...options(2, ParameterDistributionPlotType.DISTRIBUTION_PLOT),
            showIndividualRealizationValues: true,
        };
        const rug = (generateTracesForParameter(parameterData, opts) as any[]).find(
            (t) => t.mode === "markers" && Array.isArray(t.marker.line?.width),
        );
        expect(rug.marker.line.width).toEqual([1, 3, 1, 1]);
        expect(rug.marker.size).toEqual([6, 9, 6, 6]);
        expect(rug.marker.opacity).toEqual([0.6, 1, 0.6, 0.6]);
    });

    test("histogram uses bars with only the bin holding the realization highlighted", () => {
        const plotType = ParameterDistributionPlotType.HISTOGRAM;
        const [withRealization, without] = generateTracesForParameter(parameterData, options(2, plotType)) as any[];
        expect(withRealization.type).toBe("bar");
        expect(without.type).toBe("bar");
        const widths: number[] = withRealization.marker.line.width;
        expect(widths.filter((w) => w === 3)).toHaveLength(1);
        expect(new Set(withRealization.marker.color).size).toBe(2);
        expect(new Set(without.marker.color).size).toBe(1);
        expect(without.marker.line.width.every((w: number) => w === 1)).toBe(true);
        expect(generateTracesForParameter(parameterData, options(null, plotType))[0]).toMatchObject({
            type: "histogram",
        });
    });
});
