import type { ScatterData } from "plotly.js";
import { describe, expect, test } from "vitest";

import { computeP50, computeReservesP10, computeReservesP90 } from "@modules/_shared/utils/math/statistics";
import { PlotStatistic } from "@modules/InplaceVolumesNew/typesAndEnums";
import { BarSortBy, makePlotlyBarTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/bar";
import { makePlotlyBoxPlotTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/box";
import {
    calcConvergenceArray,
    makePlotlyConvergenceTraces,
} from "@modules/InplaceVolumesNew/view/utils/plotly/convergence";
import { makePlotlyDensityTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/distribution";
import { makePlotlyHistogramTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/histogram";

import { hoverTemplateToLines } from "../utils/plotlyHoverText";

const TITLE = "volon:high";
const VALUES = [10, 20, 30];
const REALIZATIONS = [230, 231, 239];

function expectEveryHoverToStartWithTitle(hovertemplate: string | string[] | undefined) {
    const templates = Array.isArray(hovertemplate) ? hovertemplate : [hovertemplate];
    expect(templates.length).toBeGreaterThan(0);
    for (const template of templates) {
        expect(hoverTemplateToLines(template ?? "")[0]).toBe(TITLE);
    }
}

describe("InplaceVolumesNew plotly trace hovers", () => {
    test("bar hovers start with the colour label", () => {
        const traces = makePlotlyBarTraces({
            title: TITLE,
            yValues: VALUES,
            xValues: ["A", "B", "C"],
            resultName: "STOIIP",
            selectorName: "ZONE",
            color: "red",
            barSortBy: BarSortBy.Xvalues,
            showStatisticalMarkers: true,
        });

        expect(traces).toHaveLength(5);
        for (const trace of traces) {
            expectEveryHoverToStartWithTitle(trace.hovertemplate);
        }
    });

    test("histogram hovers start with the colour label and the rug carries the realizations", () => {
        const traces = makePlotlyHistogramTraces({
            title: TITLE,
            values: VALUES,
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            numBins: 2,
            showStatisticalMarkers: true,
            showRealizationPoints: true,
            showStatisticalLabels: false,
            showPercentageInBar: false,
        });

        for (const trace of traces) {
            expectEveryHoverToStartWithTitle(trace.hovertemplate);
        }
        const rug = traces.find((trace) => trace.name === "Realizations")!;
        expect(rug.customdata).toEqual(REALIZATIONS);
        expect(rug.hovertemplate).toContain("Realization: %{customdata}");
        expect(rug.hovertemplate).not.toContain("pointNumber");
    });

    test("box hovers name the colour group, and points carry the realizations", () => {
        const traces = makePlotlyBoxPlotTraces({
            title: TITLE,
            values: VALUES,
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            showStatisticalMarkers: true,
            showRealizationPoints: true,
        });

        const box = traces.find((trace) => trace.type === "box")!;
        expect(box.name).toBe(TITLE);
        expect(box.hoveron).toBe("boxes+points");
        expect(box.hoverinfo).toBe("x+text+name");
        expect(box.hovertemplate).toBeUndefined();
        expect(box.boxpoints).toBe("all");
        expect(box.text).toEqual(REALIZATIONS.map((realization) => `Realization: ${realization}`));

        for (const trace of traces.filter((trace) => trace.type !== "box")) {
            expectEveryHoverToStartWithTitle(trace.hovertemplate);
        }
    });

    test("box sits in the row named by the colour label, markers included", () => {
        const traces = makePlotlyBoxPlotTraces({
            title: TITLE,
            values: VALUES,
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            showStatisticalMarkers: true,
            showRealizationPoints: false,
        });

        const box = traces.find((trace) => trace.type === "box")!;
        expect(box.orientation).toBe("h");
        expect(box.y).toEqual([TITLE, TITLE, TITLE]);
        expect(box.boxpoints).toBe(false);

        const markers = traces.filter((trace) => trace.type !== "box");
        expect(markers).toHaveLength(4);
        expect(markers.map((marker) => marker.name)).toEqual(["Mean", "P90", "P50", "P10"]);
        for (const marker of markers) {
            expect(marker.y).toEqual([TITLE]);
        }
    });

    test("violin hovers start with the colour label and points carry the realizations", () => {
        const traces = makePlotlyDensityTraces({
            title: TITLE,
            values: VALUES,
            realizations: REALIZATIONS,
            color: "red",
            resultName: "STOIIP",
            showRealizationPoints: true,
            showStatisticalMarkers: true,
            showStatisticalLabels: false,
        });

        for (const trace of traces) {
            expectEveryHoverToStartWithTitle(trace.hovertemplate);
        }
        const violin = traces.find((trace) => trace.type === "violin")!;
        expect(violin.hoveron).toBe("points+kde");
        expect(violin.hoverinfo).toContain("name");
        expect(violin.customdata).toEqual(REALIZATIONS);
        expect(violin.hovertemplate).toContain("Realization: %{customdata}");
    });
});

describe("InplaceVolumesNew plot statistics selection and P50", () => {
    test("histogram orders selected statistics, styles P50 with dots, and staggers close Mean/P50 labels", () => {
        const symmetricTraces = makePlotlyHistogramTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            numBins: 2,
            showStatisticalMarkers: true,
            selectedStatistics: [PlotStatistic.P10, PlotStatistic.P50, PlotStatistic.MEAN, PlotStatistic.P90],
            showRealizationPoints: false,
            showStatisticalLabels: true,
            showPercentageInBar: false,
        });

        const statLines = symmetricTraces.filter((trace) => trace.type === "scatter");
        expect(statLines.map((trace) => trace.name)).toEqual(["Mean", "P90", "P50", "P10"]);
        expect(statLines.map((trace) => trace.line?.dash)).toEqual(["solid", "dash", "dot", "dash"]);

        const meanTopY = (statLines[0].y as number[])[1];
        const p50TopY = (statLines[2].y as number[])[1];
        expect(p50TopY).toBeGreaterThan(meanTopY);

        // Empty selection leaves histogram at full opacity with no stat lines.
        const emptySelectionTraces = makePlotlyHistogramTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            numBins: 2,
            showStatisticalMarkers: true,
            selectedStatistics: [],
            showRealizationPoints: false,
            showStatisticalLabels: true,
            showPercentageInBar: false,
        });
        expect(emptySelectionTraces).toHaveLength(1);
        expect(emptySelectionTraces[0].marker?.opacity).toBe(1);
    });

    test("bar plot emits only selected statistics in canonical order", () => {
        const traces = makePlotlyBarTraces({
            title: TITLE,
            yValues: [10, 20, 40],
            xValues: ["A", "B", "C"],
            resultName: "STOIIP",
            selectorName: "ZONE",
            color: "red",
            barSortBy: BarSortBy.Xvalues,
            showStatisticalMarkers: true,
            selectedStatistics: [PlotStatistic.P50, PlotStatistic.P90],
        });

        const statLines = traces.filter((trace): trace is Partial<ScatterData> => trace.type === "scatter");
        expect(statLines.map((trace) => trace.name)).toEqual(["P90", "P50"]);
        expect(statLines.map((trace) => trace.line?.dash)).toEqual(["dash", "dot"]);
    });

    test("box plot draws P50 marker only when selected and uses distinct symbols", () => {
        const withP50 = makePlotlyBoxPlotTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            showStatisticalMarkers: true,
            selectedStatistics: [PlotStatistic.MEAN, PlotStatistic.P50],
            showRealizationPoints: false,
        });
        const markersWithP50 = withP50.filter((trace) => trace.type === "scatter");
        expect(markersWithP50.map((trace) => trace.name)).toEqual(["Mean", "P50"]);
        expect(markersWithP50.map((trace) => trace.marker?.symbol)).toEqual(["diamond", "circle"]);

        const withoutP50 = makePlotlyBoxPlotTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            resultName: "STOIIP",
            color: "red",
            showStatisticalMarkers: true,
            selectedStatistics: [PlotStatistic.MEAN, PlotStatistic.P90, PlotStatistic.P10],
            showRealizationPoints: false,
        });
        expect(withoutP50.filter((trace) => trace.type === "scatter").map((trace) => trace.name)).toEqual([
            "Mean",
            "P90",
            "P10",
        ]);
    });

    test("distribution plot places P50 label below when close to Mean and keeps meanline hidden on empty selection", () => {
        const symmetric = makePlotlyDensityTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            color: "red",
            resultName: "STOIIP",
            showRealizationPoints: false,
            showStatisticalMarkers: true,
            selectedStatistics: [PlotStatistic.MEAN, PlotStatistic.P50],
            showStatisticalLabels: true,
        });
        const markers = symmetric.filter((trace): trace is Partial<ScatterData> => trace.type === "scatter");
        expect(markers.map((trace) => trace.name)).toEqual(["Mean", "P50"]);
        expect(markers[0].textposition).toBe("top center");
        expect(markers[1].textposition).toBe("bottom center");

        const emptySelection = makePlotlyDensityTraces({
            title: TITLE,
            values: [10, 20, 30],
            realizations: REALIZATIONS,
            color: "red",
            resultName: "STOIIP",
            showRealizationPoints: false,
            showStatisticalMarkers: true,
            selectedStatistics: [],
            showStatisticalLabels: true,
        });
        expect(emptySelection).toHaveLength(1);
        expect(emptySelection[0].type).toBe("violin");
        expect((emptySelection[0] as { meanline?: { visible?: boolean } }).meanline?.visible).toBe(false);
    });

    test("convergence computes P90/P50/P10 identically to quantile helpers and keeps P90-P10 fill intact", () => {
        const samples = [
            { realization: 4, resultValue: 50 },
            { realization: 1, resultValue: 10 },
            { realization: 3, resultValue: 20 },
            { realization: 2, resultValue: 100 },
        ];
        const convergence = calcConvergenceArray(samples);
        const prefixValues = [10, 100, 20, 50];
        convergence.forEach((step, idx) => {
            const slice = prefixValues.slice(0, idx + 1);
            expect(step.p90).toBeCloseTo(computeReservesP90(slice), 10);
            expect(step.p50).toBeCloseTo(computeP50(slice), 10);
            expect(step.p10).toBeCloseTo(computeReservesP10(slice), 10);
        });

        const allFour = makePlotlyConvergenceTraces({
            title: TITLE,
            realValues: [1, 2, 3, 4],
            resultValues: [10, 100, 20, 50],
            color: "#ff0000",
            selectedStatistics: [PlotStatistic.MEAN, PlotStatistic.P90, PlotStatistic.P50, PlotStatistic.P10],
        });
        // P90 then P10 (filled), followed by Mean and P50 on top with no fill.
        expect(allFour.map((trace) => ({ name: trace.name, fill: trace.fill, showlegend: trace.showlegend }))).toEqual([
            { name: "P90", fill: undefined, showlegend: false },
            { name: "P10", fill: "tonexty", showlegend: false },
            { name: TITLE, fill: undefined, showlegend: true },
            { name: "P50", fill: undefined, showlegend: false },
        ]);
        expect(allFour[3].line?.dash).toBe("dot");

        // When Mean is omitted, P50 takes over the series legend entry while P90-P10 fill stays intact.
        const withoutMean = makePlotlyConvergenceTraces({
            title: TITLE,
            realValues: [1, 2, 3, 4],
            resultValues: [10, 100, 20, 50],
            color: "#ff0000",
            selectedStatistics: [PlotStatistic.P90, PlotStatistic.P50, PlotStatistic.P10],
        });
        expect(
            withoutMean.map((trace) => ({ name: trace.name, fill: trace.fill, showlegend: trace.showlegend })),
        ).toEqual([
            { name: "P90", fill: undefined, showlegend: false },
            { name: "P10", fill: "tonexty", showlegend: false },
            { name: TITLE, fill: undefined, showlegend: true },
        ]);

        // Without both P90 and P10, no tonexty fill is emitted.
        const meanAndP50Only = makePlotlyConvergenceTraces({
            title: TITLE,
            realValues: [1, 2, 3, 4],
            resultValues: [10, 100, 20, 50],
            color: "#ff0000",
            selectedStatistics: [PlotStatistic.MEAN, PlotStatistic.P50],
        });
        expect(meanAndP50Only.every((trace) => trace.fill === undefined)).toBe(true);
        expect(meanAndP50Only.map((trace) => trace.showlegend)).toEqual([true, false]);

        expect(
            makePlotlyConvergenceTraces({
                title: TITLE,
                realValues: [1, 2],
                resultValues: [10, 20],
                color: "#ff0000",
                selectedStatistics: [],
            }),
        ).toEqual([]);
    });
});
