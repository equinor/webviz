import { formatRgb, parse } from "culori";
import type { BarData, BoxData, Data, HistogramData, Layout, ScatterData, ViolinData } from "plotly.js";

import { makeHistogramTrace } from "@modules/_shared/histogram";
import {
    computeLogSpaceKernelDensity,
    countValuesInLog10Bins,
    makeLog10BinEdges,
} from "@modules/_shared/utils/math/logSpaceDistributions";
import { computeQuantile } from "@modules/_shared/utils/math/statistics";

import { HistogramMode, ParameterDistributionPlotType } from "../../typesAndEnums";

import type { EnsembleParameterRealizationsAndValues, EnsembleSetParameterArray } from "./ensembleSetParameterArray";

export interface TraceGenerationOptions {
    plotType: ParameterDistributionPlotType;
    showIndividualRealizationValues: boolean;
    showPercentilesAndMeanLines: boolean;
    histogramMode: HistogramMode;
    xAxisIsLogarithmic: boolean;
}

function makeTransparentColor(color: string, opacity: number): string {
    const parsed = parse(color);
    if (!parsed) {
        return color;
    }
    return formatRgb({ ...parsed, alpha: opacity });
}

function computeNumHistogramBins(numValues: number): number {
    return Math.min(20, Math.max(5, Math.floor(Math.sqrt(numValues))));
}

/**
 * Creates quantile (P10, P90) and mean marker traces for a parameter
 */
export function createQuantileAndMeanMarkerTraces(
    parameterValues: number[],
    yPosition: number,
    ensembleColor: string | undefined,
): Partial<ScatterData>[] {
    const p90 = computeQuantile(parameterValues, 0.9);
    const p10 = computeQuantile(parameterValues, 0.1);
    const mean = parameterValues.reduce((a, b) => a + b, 0) / parameterValues.length;

    const p10Trace: Partial<ScatterData> = {
        x: [p10],
        y: [yPosition],
        type: "scatter",
        hoverinfo: "x+text",
        hovertext: "P10",
        showlegend: false,
        marker: { color: ensembleColor, symbol: "x", size: 10 },
    };

    const meanTrace: Partial<ScatterData> = {
        x: [mean],
        y: [yPosition],
        type: "scatter",
        hoverinfo: "x+text",
        hovertext: "Mean",
        showlegend: false,
        marker: { color: ensembleColor, symbol: "x", size: 10 },
    };

    const p90Trace: Partial<ScatterData> = {
        x: [p90],
        y: [yPosition],
        type: "scatter",
        hoverinfo: "x+text",
        hovertext: "P90",
        showlegend: false,
        marker: { color: ensembleColor, symbol: "x", size: 10 },
    };

    return [p10Trace, meanTrace, p90Trace];
}

/**
 * Creates a distribution plot trace (violin plot) for an ensemble
 */
export function createDistributionTrace(ensembleData: EnsembleParameterRealizationsAndValues): Partial<ViolinData> {
    return {
        x: ensembleData.values,
        type: "violin",
        spanmode: "hard",
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
        marker: { color: ensembleData.ensembleColor },
        showlegend: false,
        y0: 0,
        hoverinfo: "none",
        meanline: { visible: true },
        orientation: "h",
        side: "positive",
        width: 2,
        points: false,
    };
}

/**
 * Creates distribution plot traces for a logarithmic parameter. Plotly's violin trace estimates the density in
 * linear space even on a logarithmic axis, so the density is estimated in log10 space here and drawn as a filled
 * curve shaped like the positive half of the violin, with a line at the geometric mean.
 */
export function createLogSpaceDistributionTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
): Partial<ScatterData>[] {
    const kde = computeLogSpaceKernelDensity(ensembleData.values);
    if (!kde) {
        return [];
    }

    const maxDensity = Math.max(...kde.density);
    const scale = maxDensity > 0 ? 1 / maxDensity : 1;
    const common: Partial<ScatterData> = {
        type: "scatter",
        mode: "lines",
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
        showlegend: false,
        hoverinfo: "none",
        line: { color: ensembleData.ensembleColor, width: 2 },
    };

    const densityTrace: Partial<ScatterData> = {
        ...common,
        x: kde.gridLog10.map((t) => Math.pow(10, t)),
        y: kde.density.map((d) => d * scale),
        fill: "tozeroy",
        fillcolor: makeTransparentColor(ensembleData.ensembleColor, 0.5),
    };

    const geometricMean = Math.pow(10, kde.meanLog10);
    const meanLineTrace: Partial<ScatterData> = {
        ...common,
        x: [geometricMean, geometricMean],
        y: [0, kde.densityAtMean * scale],
        hoverinfo: "x+text",
        hovertext: "Geometric mean",
    };

    return [densityTrace, meanLineTrace];
}

/**
 * Creates a rug plot trace for individual realization values
 */
export function createRugTrace(
    ensembleData: EnsembleParameterRealizationsAndValues,
    yPosition: number,
): Partial<ScatterData> {
    const hoverText = ensembleData.values.map((_, i) => `Realization: ${ensembleData.realizations[i]}`);
    const yValues = ensembleData.values.map(() => yPosition);

    return {
        x: ensembleData.values,
        y: yValues,
        type: "scatter",
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
        hovertext: hoverText,
        hoverinfo: "x+text+name",
        mode: "markers",
        marker: { color: ensembleData.ensembleColor, symbol: "line-ns-open" },
        showlegend: false,
    };
}

/**
 * Creates a box plot trace for an ensemble
 */
export function createBoxTrace(
    ensembleData: EnsembleParameterRealizationsAndValues,
    verticalPosition: number,
    showIndividualRealizationValues: boolean,
): Partial<BoxData> {
    const hoverText = ensembleData.values.map((_, i) => `Realization: ${ensembleData.realizations[i]}`);

    return {
        x: ensembleData.values,
        type: "box",
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
        marker: { color: ensembleData.ensembleColor },
        showlegend: false,
        y0: verticalPosition,
        hoverinfo: "x+text+name",
        hovertext: hoverText,
        orientation: "h",
        width: 2,
        boxpoints: showIndividualRealizationValues ? "all" : "outliers",
    };
}

/**
 * Creates histogram traces for a linear parameter. All ensembles share the same bin edges (common range, bin count
 * taken from the largest ensemble) so that overlayed, stacked and grouped modes line up.
 */
export function createLinearHistogramTraces(
    ensembleDataArr: EnsembleParameterRealizationsAndValues[],
): Partial<HistogramData>[] {
    const allValues = ensembleDataArr.flatMap((ensembleData) => ensembleData.values);
    if (allValues.length === 0) {
        return [];
    }

    const maxNumValues = Math.max(...ensembleDataArr.map((ensembleData) => ensembleData.values.length));
    const numBins = computeNumHistogramBins(maxNumValues);
    const xRange = {
        min: allValues.reduce((min, v) => Math.min(min, v), Infinity),
        max: allValues.reduce((max, v) => Math.max(max, v), -Infinity),
    };

    return ensembleDataArr.map((ensembleData) => {
        const histogramTrace = makeHistogramTrace({
            xValues: ensembleData.values,
            numBins,
            xRange,
            color: ensembleData.ensembleColor,
            showPercentageInBar: false,
        });

        return {
            ...histogramTrace,
            name: ensembleData.ensembleDisplayName,
            showlegend: false,
            opacity: 0.7,
        };
    });
}

/**
 * Creates histogram traces for a logarithmic parameter. Plotly bins histograms in linear space even on a
 * logarithmic axis, so the values are binned in log10 space here and drawn as bar traces whose edges are given in
 * linear units. All ensembles share the same bin edges so that stacked and grouped modes line up; in grouped mode
 * each bin is split evenly (in log10 space) between the ensembles.
 */
export function createLogSpaceHistogramTraces(
    ensembleDataArr: EnsembleParameterRealizationsAndValues[],
    histogramMode: HistogramMode,
): Partial<BarData>[] {
    const allValues = ensembleDataArr.flatMap((ensembleData) => ensembleData.values);
    const maxNumValues = Math.max(0, ...ensembleDataArr.map((ensembleData) => ensembleData.values.length));
    const edgesLog10 = makeLog10BinEdges(allValues, computeNumHistogramBins(maxNumValues));
    if (!edgesLog10) {
        return [];
    }

    const numSlots = histogramMode === HistogramMode.GROUPED ? ensembleDataArr.length : 1;

    return ensembleDataArr.map((ensembleData, ensembleIndex) => {
        const slot = numSlots > 1 ? ensembleIndex : 0;
        const counts = countValuesInLog10Bins(ensembleData.values, edgesLog10);
        const total = counts.reduce((sum, count) => sum + count, 0);

        const x: number[] = [];
        const width: number[] = [];
        const y: number[] = [];
        const customdata: [number, number][] = [];
        for (let i = 0; i < counts.length; i++) {
            const binLo = edgesLog10[i];
            const binHi = edgesLog10[i + 1];
            const slotSize = (binHi - binLo) / numSlots;
            const slotLo = Math.pow(10, binLo + slot * slotSize);
            const slotHi = Math.pow(10, binLo + (slot + 1) * slotSize);
            x.push(slotLo);
            width.push(slotHi - slotLo);
            y.push(total > 0 ? (counts[i] / total) * 100 : 0);
            customdata.push([Math.pow(10, binLo), Math.pow(10, binHi)]);
        }

        return {
            type: "bar",
            x,
            y,
            width,
            // Bars start at x and extend by width, so the bar covers exactly its (sub-)bin on the log axis.
            // Setting offset also keeps Plotly from re-positioning the bars in grouped barmode.
            offset: 0,
            customdata,
            name: ensembleData.ensembleDisplayName,
            showlegend: false,
            opacity: 0.7,
            marker: {
                color: ensembleData.ensembleColor,
                opacity: 0.8,
                line: { color: "black", width: 1 },
            },
            hovertemplate:
                "Range: %{customdata[0]:.3~g} – %{customdata[1]:.3~g}<br>Percentage: %{y:.2f}%<extra></extra>",
        };
    });
}

export function generateLayoutForParameter({
    width,
    height,
    title,
    xAxisIsLogarithmic,
    showZeroLine,
    barmode,
}: {
    width: number;
    height: number;
    title: string;
    xAxisIsLogarithmic: boolean;
    showZeroLine: boolean;
    barmode: HistogramMode;
}): Partial<Layout> {
    return {
        width: width,
        height: height,

        margin: { l: 50, r: 10, b: 50, t: 50 },
        title: {
            text: title,
            x: 0.5,
            y: 0.95,
            font: { size: 10 },
            xanchor: "center",
            yanchor: "top",
        },
        barmode: barmode as any,
        xaxis: {
            title: { text: title },
            mirror: true,
            showline: true,
            zeroline: false,
            linecolor: "white",
            type: xAxisIsLogarithmic ? "log" : "linear",
            exponentformat: "power",
            // Log ticks are pure powers of ten, so every tick needs its exponent
            showexponent: xAxisIsLogarithmic ? "all" : "last",
        },
        yaxis: {
            showticklabels: false,
            showgrid: false,
            zeroline: showZeroLine,
            mirror: true,
            showline: true,
            linecolor: "white",
        },
    };
}
/**
 * Generates all traces for a single parameter based on plot type and options
 */
export function generateTracesForParameter(
    parameterData: EnsembleSetParameterArray,
    options: TraceGenerationOptions,
): Data[] {
    const { plotType, histogramMode, xAxisIsLogarithmic: isLogarithmic } = options;
    const traces: Data[] = [];

    // Histogram traces are created for all ensembles at once so that they share the same bins
    if (plotType === ParameterDistributionPlotType.HISTOGRAM) {
        const ensembleDataArr = parameterData.ensembleParameterRealizationAndValues;
        if (isLogarithmic) {
            traces.push(...createLogSpaceHistogramTraces(ensembleDataArr, histogramMode));
        } else {
            traces.push(...createLinearHistogramTraces(ensembleDataArr));
        }
    }

    parameterData.ensembleParameterRealizationAndValues.forEach((ensembleData, index) => {
        if (plotType === ParameterDistributionPlotType.DISTRIBUTION_PLOT) {
            traces.push(...generateDistributionPlotTraces(ensembleData, index, options, isLogarithmic));
        } else if (plotType === ParameterDistributionPlotType.BOX_PLOT) {
            traces.push(...generateBoxPlotTraces(ensembleData, index, options));
        } else if (plotType === ParameterDistributionPlotType.HISTOGRAM) {
            traces.push(...generateHistogramMarkerTraces(ensembleData, options));
        }
    });
    return traces;
}
function generateDistributionPlotTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    index: number,
    options: TraceGenerationOptions,
    isLogarithmic: boolean,
): Data[] {
    const { showIndividualRealizationValues, showPercentilesAndMeanLines } = options;
    const traces: Data[] = [];
    // Add main distribution trace
    if (isLogarithmic) {
        traces.push(...createLogSpaceDistributionTraces(ensembleData));
    } else {
        traces.push(createDistributionTrace(ensembleData));
    }
    const yPosition = 0;
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        traces.push(...createQuantileAndMeanMarkerTraces(ensembleData.values, yPosition, ensembleData.ensembleColor));
    }
    // Add rug plot for individual realizations if enabled
    if (showIndividualRealizationValues) {
        const rugYPosition = -0.1 - index * 0.1;
        const rugTrace = createRugTrace(ensembleData, rugYPosition);
        traces.push(rugTrace);
    }
    return traces;
}
function generateBoxPlotTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    index: number,
    options: TraceGenerationOptions,
): Data[] {
    const { showIndividualRealizationValues, showPercentilesAndMeanLines } = options;
    const traces: Data[] = [];
    const verticalPosition = index * 3;
    // Add main box trace
    const boxTrace = createBoxTrace(ensembleData, verticalPosition, showIndividualRealizationValues);
    traces.push(boxTrace);
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        traces.push(
            ...createQuantileAndMeanMarkerTraces(ensembleData.values, verticalPosition, ensembleData.ensembleColor),
        );
    }
    return traces;
}
function generateHistogramMarkerTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    options: TraceGenerationOptions,
): Data[] {
    const { showPercentilesAndMeanLines } = options;
    const traces: Data[] = [];
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        const yPosition = 1;
        traces.push(...createQuantileAndMeanMarkerTraces(ensembleData.values, yPosition, ensembleData.ensembleColor));
    }
    return traces;
}
