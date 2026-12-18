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
    test("does not add highlight marker traces or dim the statistical markers", () => {
        for (const plotType of [
            ParameterDistributionPlotType.BOX_PLOT,
            ParameterDistributionPlotType.DISTRIBUTION_PLOT,
        ]) {
            const opts = { ...options(2, plotType), showPercentilesAndMeanLines: true };
            const traces = generateTracesForParameter(parameterData, opts) as any[];
            const crosses = traces.filter((t) => t.marker?.symbol === "x");
            expect(crosses).toHaveLength(6);
            expect(crosses.every((t) => t.marker.opacity === undefined && t.marker.line === undefined)).toBe(true);
        }
    });

    test.each([ParameterDistributionPlotType.DISTRIBUTION_PLOT, ParameterDistributionPlotType.HISTOGRAM])(
        "rug of the highlighted realization is larger and thicker, the others lightened (%s)",
        (plotType) => {
            const opts = { ...options(2, plotType), showIndividualRealizationValues: true };
            const rug = (generateTracesForParameter(parameterData, opts) as any[]).find(
                (t) => t.mode === "markers" && Array.isArray(t.marker.line?.width),
            );
            expect(rug.marker.line.width).toEqual([1, 3, 1, 1]);
            expect(rug.marker.size).toEqual([9, 14, 9, 9]);
            expect(rug.marker.color[1]).toBe("red");
            expect(rug.marker.color[0]).not.toBe("red");
        },
    );

    test("histogram stays a plain histogram when a realization is highlighted", () => {
        const plotType = ParameterDistributionPlotType.HISTOGRAM;
        const traces = generateTracesForParameter(parameterData, options(2, plotType)) as any[];
        expect(traces.map((t) => t.type)).toEqual(["histogram", "histogram"]);
        expect(traces).toEqual(generateTracesForParameter(parameterData, options(null, plotType)));
    });
});
