import type { BarData, BoxData, HistogramData, ScatterData, ViolinData } from "plotly.js";
import { describe, expect, test } from "vitest";

import { BarSortBy, makePlotlyBarTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/bar";
import { makePlotlyBoxPlotTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/box";
import { makePlotlyConvergenceTraces } from "@modules/InplaceVolumesNew/view/utils/plotly/convergence";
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
            highlightedRealization: null,
        });

        expect(traces).toHaveLength(4);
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
            highlightedRealization: null,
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
            highlightedRealization: null,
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
            highlightedRealization: null,
        });

        const box = traces.find((trace) => trace.type === "box")!;
        expect(box.orientation).toBe("h");
        expect(box.y).toEqual([TITLE, TITLE, TITLE]);
        expect(box.boxpoints).toBe(false);

        const markers = traces.filter((trace) => trace.type !== "box");
        expect(markers).toHaveLength(3);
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
            highlightedRealization: null,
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

    describe("highlighted realization", () => {
        const HIGHLIGHTED = REALIZATIONS[1];
        const common = { title: TITLE, values: VALUES, realizations: REALIZATIONS, color: "red" };
        const findByName = (
            traces: Partial<BarData | BoxData | HistogramData | ScatterData | ViolinData>[],
            name: string,
        ) => traces.filter((trace) => trace.name === name);

        test("box gets a marker at the value, and highlights the point only when points are shown", () => {
            const make = (showRealizationPoints: boolean) =>
                makePlotlyBoxPlotTraces({
                    ...common,
                    resultName: "STOIIP",
                    showStatisticalMarkers: false,
                    showRealizationPoints,
                    highlightedRealization: HIGHLIGHTED,
                });

            const withoutPoints = make(false);
            const marker = findByName(withoutPoints, `Realization ${HIGHLIGHTED}`)[0];
            expect(marker.x).toEqual([20]);
            expect(marker.y).toEqual([TITLE]);
            expect(withoutPoints[0]).not.toHaveProperty("selectedpoints");
            expect(make(true)[0]).toHaveProperty("selectedpoints", [1]);
        });

        test("violin gets a marker at the value, and highlights the point only when points are shown", () => {
            const make = (showRealizationPoints: boolean) =>
                makePlotlyDensityTraces({
                    ...common,
                    resultName: "STOIIP",
                    showRealizationPoints,
                    showStatisticalMarkers: false,
                    showStatisticalLabels: false,
                    highlightedRealization: HIGHLIGHTED,
                });

            const withoutPoints = make(false);
            const line = findByName(withoutPoints, `Realization ${HIGHLIGHTED}`)[0] as Partial<ScatterData>;
            expect(line.mode).toBe("markers");
            expect(line.marker?.color).toBe("red");
            expect(line.x).toEqual([20]);
            expect(withoutPoints[0]).not.toHaveProperty("selectedpoints");
            expect(make(true)[0]).toHaveProperty("selectedpoints", [1]);
        });

        test("histogram highlights the bin holding the value, and highlights the rug point only when shown", () => {
            const make = (showRealizationPoints: boolean) =>
                makePlotlyHistogramTraces({
                    ...common,
                    resultName: "STOIIP",
                    numBins: 2,
                    showStatisticalMarkers: false,
                    showRealizationPoints,
                    showStatisticalLabels: false,
                    showPercentageInBar: false,
                    highlightedRealization: HIGHLIGHTED,
                });

            const withoutPoints = make(false);
            expect(findByName(withoutPoints, "Realizations")).toHaveLength(0);
            // The bin size is marginally above 10, so 10 and 20 share the first bin
            const bars = withoutPoints.find((trace) => trace.type === "bar")!;
            expect((bars.y as number[])[0]).toBeCloseTo((2 / 3) * 100, 5);
            expect((bars.marker!.opacity as number[])[0]).toBe(1);
            expect((bars.marker!.opacity as number[])[1]).toBe(0.7);
            expect((bars.hovertemplate as string[])[0]).toContain(`Realization ${HIGHLIGHTED}`);
            expect((bars.hovertemplate as string[])[1]).not.toContain("Realization");

            const rug = findByName(make(true), "Realizations")[0] as Partial<ScatterData>;
            expect((rug.marker!.size as number[])[1]).toBeGreaterThan((rug.marker!.size as number[])[0]);
        });

        test("convergence marks the realization on the mean curve", () => {
            const traces = makePlotlyConvergenceTraces({
                title: TITLE,
                realValues: REALIZATIONS,
                resultValues: VALUES,
                color: "red",
                highlightedRealization: HIGHLIGHTED,
            });
            const marker = findByName(traces, `Realization ${HIGHLIGHTED}`)[0];
            expect(marker.x).toEqual([HIGHLIGHTED]);
            expect(marker.y).toEqual([15]);
        });

        test("nothing is added when the realization is not in the data", () => {
            const traces = makePlotlyBoxPlotTraces({
                ...common,
                resultName: "STOIIP",
                showStatisticalMarkers: false,
                showRealizationPoints: true,
                highlightedRealization: 1,
            });
            expect(traces).toHaveLength(1);
            expect(traces[0]).not.toHaveProperty("selectedpoints");
        });

        test("only a bar per realization is highlighted, and the others are dimmed", () => {
            const makeBarOpacity = (selectorName: string, highlightedRealization: number | null) =>
                (
                    makePlotlyBarTraces({
                        title: TITLE,
                        yValues: VALUES,
                        xValues: REALIZATIONS,
                        resultName: "STOIIP",
                        selectorName,
                        color: "red",
                        barSortBy: BarSortBy.Xvalues,
                        showStatisticalMarkers: false,
                        highlightedRealization,
                    })[0].marker as { opacity: number[] }
                ).opacity;

            expect(makeBarOpacity("REAL", HIGHLIGHTED)).toEqual([0.6, 1, 0.6]);
            expect(makeBarOpacity("ZONE", HIGHLIGHTED)).toEqual([0.8, 0.8, 0.8]);
            expect(makeBarOpacity("REAL", null)).toEqual([0.8, 0.8, 0.8]);
        });

        test("statistical markers are dimmed only while a plotted realization is highlighted", () => {
            const getMarkerOpacity = (highlightedRealization: number | null) =>
                makePlotlyBoxPlotTraces({
                    ...common,
                    resultName: "STOIIP",
                    showStatisticalMarkers: true,
                    showRealizationPoints: false,
                    highlightedRealization,
                }).filter((trace) => trace.name !== `Realization ${HIGHLIGHTED}` && trace.type === "scatter")[0].marker
                    ?.opacity;

            expect(getMarkerOpacity(HIGHLIGHTED)).toBe(0.6);
            expect(getMarkerOpacity(1)).toBe(1);
            expect(getMarkerOpacity(null)).toBe(1);
        });
    });
});
