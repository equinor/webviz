import type { BoxData, Data, HistogramData, Layout, ScatterData, ViolinData } from "plotly.js";

import { makeHistogramTrace } from "@modules/_shared/histogram";
import { computeQuantile } from "@modules/_shared/utils/math/statistics";
import {
    HIGHLIGHTED_SMALL_POINT_SIZE,
    highlightPointsOfTrace,
} from "@modules/_shared/utils/plotly/realizationHighlight";
import { makeRealizationRugTrace } from "@modules/_shared/utils/plotly/rugTrace";

import type { HistogramMode } from "../../typesAndEnums";
import { ParameterDistributionPlotType } from "../../typesAndEnums";

import type { EnsembleParameterRealizationsAndValues, EnsembleSetParameterArray } from "./ensembleSetParameterArray";

export interface TraceGenerationOptions {
    plotType: ParameterDistributionPlotType;
    showIndividualRealizationValues: boolean;
    showPercentilesAndMeanLines: boolean;
    histogramMode: HistogramMode;
    highlightedRealization: number | null;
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
 * Creates a rug plot trace for individual realization values
 */
export function createRugTrace(
    ensembleData: EnsembleParameterRealizationsAndValues,
    yPosition: number,
    highlightedRealization: number | null = null,
): Partial<ScatterData> {
    return {
        ...makeRealizationRugTrace({
            values: ensembleData.values,
            realizations: ensembleData.realizations,
            color: ensembleData.ensembleColor,
            highlightedRealization,
            y: yPosition,
            hovertemplate: "Value: %{x}<br>Realization: %{customdata}<extra>%{fullData.name}</extra>",
        }),
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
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
 * Creates a histogram trace for an ensemble
 */
export function createHistogramTrace(ensembleData: EnsembleParameterRealizationsAndValues): Partial<HistogramData> {
    const numBins = Math.min(20, Math.max(5, Math.floor(Math.sqrt(ensembleData.values.length))));
    return {
        ...makeHistogramTrace({
            xValues: ensembleData.values,
            numBins: numBins,
            color: ensembleData.ensembleColor,
            showPercentageInBar: false,
        }),
        name: ensembleData.ensembleDisplayName,
        showlegend: false,
    };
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
    const { plotType } = options;
    const traces: Data[] = [];
    parameterData.ensembleParameterRealizationAndValues.forEach((ensembleData, index) => {
        if (plotType === ParameterDistributionPlotType.DISTRIBUTION_PLOT) {
            traces.push(...generateDistributionPlotTraces(ensembleData, index, options));
        } else if (plotType === ParameterDistributionPlotType.BOX_PLOT) {
            traces.push(...generateBoxPlotTraces(ensembleData, index, options));
        } else if (plotType === ParameterDistributionPlotType.HISTOGRAM) {
            traces.push(...generateHistogramTraces(ensembleData, index, options));
        }
    });
    return traces;
}
function generateDistributionPlotTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    index: number,
    options: TraceGenerationOptions,
): Data[] {
    const { showIndividualRealizationValues, showPercentilesAndMeanLines } = options;
    const traces: Data[] = [];
    // Add main distribution trace
    const distributionTrace = createDistributionTrace(ensembleData);
    traces.push(distributionTrace);
    const yPosition = 0;
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        traces.push(...createQuantileAndMeanMarkerTraces(ensembleData.values, yPosition, ensembleData.ensembleColor));
    }
    // Add rug plot for individual realizations if enabled
    if (showIndividualRealizationValues) {
        const rugYPosition = -0.1 - index * 0.1;
        traces.push(createRugTrace(ensembleData, rugYPosition, options.highlightedRealization));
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
    if (showIndividualRealizationValues) {
        highlightPointsOfTrace(boxTrace, ensembleData.realizations, options.highlightedRealization, {
            size: HIGHLIGHTED_SMALL_POINT_SIZE,
        });
    }
    traces.push(boxTrace);
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        traces.push(
            ...createQuantileAndMeanMarkerTraces(ensembleData.values, verticalPosition, ensembleData.ensembleColor),
        );
    }
    return traces;
}
// The histogram y-axis is in percent, so the rug rows need a spacing larger than the tick height
const HISTOGRAM_RUG_SPACING = 4;

function generateHistogramTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    index: number,
    options: TraceGenerationOptions,
): Data[] {
    const { showIndividualRealizationValues, showPercentilesAndMeanLines, highlightedRealization } = options;
    const traces: Data[] = [createHistogramTrace(ensembleData)];

    if (showIndividualRealizationValues) {
        traces.push(createRugTrace(ensembleData, -HISTOGRAM_RUG_SPACING * (index + 1), highlightedRealization));
    }

    if (showPercentilesAndMeanLines) {
        const yPosition = 1;
        traces.push(...createQuantileAndMeanMarkerTraces(ensembleData.values, yPosition, ensembleData.ensembleColor));
    }
    return traces;
}
