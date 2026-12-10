import { formatRgb, parse } from "culori";
import type { BarData, BoxData, Data, HistogramData, Layout, ScatterData, ViolinData } from "plotly.js";

import { makeHistogramTrace } from "@modules/_shared/histogram";
import { computeQuantile } from "@modules/_shared/utils/math/statistics";

import { HistogramMode, ParameterDistributionPlotType } from "../../typesAndEnums";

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
    opacity = 1,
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
        marker: { color: ensembleColor, symbol: "x", size: 10, opacity },
    };

    const meanTrace: Partial<ScatterData> = {
        x: [mean],
        y: [yPosition],
        type: "scatter",
        hoverinfo: "x+text",
        hovertext: "Mean",
        showlegend: false,
        marker: { color: ensembleColor, symbol: "x", size: 10, opacity },
    };

    const p90Trace: Partial<ScatterData> = {
        x: [p90],
        y: [yPosition],
        type: "scatter",
        hoverinfo: "x+text",
        hovertext: "P90",
        showlegend: false,
        marker: { color: ensembleColor, symbol: "x", size: 10, opacity },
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
    const hasHighlighted =
        highlightedRealization !== null && ensembleData.realizations.includes(highlightedRealization);
    const isHighlighted = (i: number) => hasHighlighted && ensembleData.realizations[i] === highlightedRealization;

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
        // The highlighted realization gets a wider and slightly taller marker
        marker: {
            color: ensembleData.ensembleColor,
            symbol: "line-ns-open",
            size: ensembleData.values.map((_, i) => (isHighlighted(i) ? HIGHLIGHTED_RUG_MARKER_SIZE : RUG_MARKER_SIZE)),
            opacity: ensembleData.values.map((_, i) => (hasHighlighted && !isHighlighted(i) ? DIMMED_OPACITY : 1)),
            line: {
                color: ensembleData.ensembleColor,
                width: ensembleData.values.map((_, i) => (isHighlighted(i) ? HIGHLIGHTED_LINE_WIDTH : 1)),
            },
        },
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
 * Creates a histogram trace for an ensemble
 */
export function createHistogramTrace(
    ensembleData: EnsembleParameterRealizationsAndValues,
    highlightedRealization: number | null = null,
    sharedBins: HistogramBins | null = null,
): Partial<HistogramData> | Partial<BarData> {
    const histogramTrace = makeEnsembleHistogramTrace(ensembleData);

    if (highlightedRealization !== null && histogramTrace.xbins) {
        return createHistogramBarTraceWithHighlightedBin(
            ensembleData,
            sharedBins ?? (histogramTrace.xbins as HistogramBins),
            findHighlightedValue(ensembleData, highlightedRealization),
            highlightedRealization,
        );
    }

    return {
        ...histogramTrace,
        name: ensembleData.ensembleDisplayName,
        showlegend: false,
        opacity: 0.7,
    };
}

type HistogramBins = { start: number; size: number };

function makeEnsembleHistogramTrace(ensembleData: EnsembleParameterRealizationsAndValues) {
    const numBins = Math.min(20, Math.max(5, Math.floor(Math.sqrt(ensembleData.values.length))));
    return makeHistogramTrace({
        xValues: ensembleData.values,
        numBins: numBins,
        color: ensembleData.ensembleColor,
        showPercentageInBar: false,
    });
}

const HIGHLIGHTED_MARKER_SIZE = 10;
const HIGHLIGHTED_LINE_WIDTH = 3;
const RUG_MARKER_SIZE = 6;
const HIGHLIGHTED_BOX_POINT_SIZE = 9;
const HIGHLIGHTED_RUG_MARKER_SIZE = 9;
const DIMMED_OPACITY = 0.6;
// Native histogram traces are drawn with marker opacity 0.8 and trace opacity 0.7
const HISTOGRAM_BIN_OPACITY = 0.8 * 0.7;

function applyOpacityToColor(color: string, opacity: number): string {
    const parsed = parse(color);
    if (!parsed) return color;
    parsed.alpha = opacity;
    return formatRgb(parsed);
}

/**
 * A histogram drawn as bars, to style the bin holding the highlighted realization: full opacity and a thick
 * border in the solid ensemble color, while the other bins are dimmed. Mixing bar and native histogram traces breaks stacking, so the
 * traces of all ensembles are bars while a realization is highlighted, also those not holding it. Like Plotly's
 * histograms, ensembles share the bins of the first one when stacked or grouped, so that they line up. When
 * overlaid, each keeps its own.
 */
function createHistogramBarTraceWithHighlightedBin(
    ensembleData: EnsembleParameterRealizationsAndValues,
    bins: HistogramBins,
    highlightedValue: number | null,
    highlightedRealization: number,
): Partial<BarData> {
    const getBinIndex = (value: number) => (bins.size === 0 ? 0 : Math.floor((value - bins.start) / bins.size));
    const binIndices = ensembleData.values.map(getBinIndex);
    const firstIndex = Math.min(...binIndices);
    const lastIndex = Math.max(...binIndices);
    const counts = new Array<number>(lastIndex - firstIndex + 1).fill(0);
    for (const index of binIndices) counts[index - firstIndex]++;
    const percentages = counts.map((count) => (count / ensembleData.values.length) * 100);
    const highlightedBin = highlightedValue === null ? null : getBinIndex(highlightedValue) - firstIndex;
    const isHighlighted = (binIndex: number) => binIndex === highlightedBin;

    return {
        x: percentages.map((_, binIndex) => bins.start + (binIndex + firstIndex + 0.5) * bins.size),
        y: percentages,
        type: "bar",
        name: ensembleData.ensembleDisplayName,
        showlegend: false,
        // Opacity is applied to the fill color only, as marker opacity would also fade the border
        marker: {
            color: percentages.map((_, binIndex) => {
                const isFullOpacity = highlightedBin === null || isHighlighted(binIndex);
                return applyOpacityToColor(
                    ensembleData.ensembleColor,
                    isFullOpacity ? HISTOGRAM_BIN_OPACITY : HISTOGRAM_BIN_OPACITY * DIMMED_OPACITY,
                );
            }),
            line: {
                color: "black",
                width: percentages.map((_, binIndex) => (isHighlighted(binIndex) ? 3 : 1)),
            },
        },
        hovertemplate: percentages.map((percentage, binIndex) => {
            const left = bins.start + (binIndex + firstIndex) * bins.size;
            const highlightLine = isHighlighted(binIndex)
                ? `<br><b>Realization ${highlightedRealization}</b> is in this bin`
                : "";
            return `Range: ${left.toPrecision(4)} - ${(left + bins.size).toPrecision(4)}<br>Percentage: ${percentage.toFixed(2)}%${highlightLine}<extra></extra>`;
        }),
    };
}

function findHighlightedValue(
    ensembleData: EnsembleParameterRealizationsAndValues,
    highlightedRealization: number | null,
): number | null {
    if (highlightedRealization === null) return null;
    const index = ensembleData.realizations.indexOf(highlightedRealization);
    return index === -1 ? null : ensembleData.values[index];
}

function dimUnhighlightedPointsOfBoxTrace(
    trace: Partial<BoxData>,
    ensembleData: EnsembleParameterRealizationsAndValues,
    highlightedRealization: number | null,
): void {
    const pointIndex = highlightedRealization === null ? -1 : ensembleData.realizations.indexOf(highlightedRealization);
    if (pointIndex === -1) return;

    Object.assign(trace, {
        selectedpoints: [pointIndex],
        selected: { marker: { size: HIGHLIGHTED_BOX_POINT_SIZE, opacity: 1 } },
        unselected: { marker: { opacity: DIMMED_OPACITY } },
    });
}

/** Cross marking the highlighted realization, in the style of the statistical markers */
function createHighlightMarkerTrace(
    ensembleData: EnsembleParameterRealizationsAndValues,
    value: number,
    realization: number,
    yPosition: number,
): Partial<ScatterData> {
    return {
        x: [value],
        y: [yPosition],
        type: "scatter",
        mode: "markers",
        name: ensembleData.ensembleDisplayName,
        legendgroup: ensembleData.ensembleDisplayName,
        hoverinfo: "x+text+name",
        hovertext: `Realization: ${realization}`,
        showlegend: false,
        marker: {
            color: ensembleData.ensembleColor,
            symbol: "x",
            size: HIGHLIGHTED_MARKER_SIZE,
            line: { color: ensembleData.ensembleColor, width: HIGHLIGHTED_LINE_WIDTH },
        },
    };
}

export function generateLayoutForParameter({
    width,
    height,
    title,
    xAxisIsLogarithmic,
    showZeroLine,
    barmode,
    numEnsembles,
}: {
    width: number;
    height: number;
    title: string;
    xAxisIsLogarithmic: boolean;
    showZeroLine: boolean;
    barmode: HistogramMode;
    numEnsembles: number;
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
        bargap: barmode === HistogramMode.GROUPED && numEnsembles > 1 ? 0.2 : 0,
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
    const firstEnsembleData = parameterData.ensembleParameterRealizationAndValues[0];
    const sharedBins =
        firstEnsembleData && options.histogramMode !== HistogramMode.OVERLAY
            ? ((makeEnsembleHistogramTrace(firstEnsembleData).xbins as HistogramBins | undefined) ?? null)
            : null;
    parameterData.ensembleParameterRealizationAndValues.forEach((ensembleData, index) => {
        if (plotType === ParameterDistributionPlotType.DISTRIBUTION_PLOT) {
            traces.push(...generateDistributionPlotTraces(ensembleData, index, options));
        } else if (plotType === ParameterDistributionPlotType.BOX_PLOT) {
            traces.push(...generateBoxPlotTraces(ensembleData, index, options));
        } else if (plotType === ParameterDistributionPlotType.HISTOGRAM) {
            traces.push(...generateHistogramTraces(ensembleData, options, sharedBins));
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
    const highlightedValue = findHighlightedValue(ensembleData, options.highlightedRealization);
    const statisticalMarkerOpacity = highlightedValue === null ? 1 : DIMMED_OPACITY;
    if (showPercentilesAndMeanLines) {
        traces.push(
            ...createQuantileAndMeanMarkerTraces(
                ensembleData.values,
                yPosition,
                ensembleData.ensembleColor,
                statisticalMarkerOpacity,
            ),
        );
    }
    // Add rug plot for individual realizations if enabled
    if (showIndividualRealizationValues) {
        const rugYPosition = -0.1 - index * 0.1;
        traces.push(createRugTrace(ensembleData, rugYPosition, options.highlightedRealization));
    }
    if (highlightedValue !== null && options.highlightedRealization !== null) {
        traces.push(
            createHighlightMarkerTrace(ensembleData, highlightedValue, options.highlightedRealization, yPosition),
        );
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
        dimUnhighlightedPointsOfBoxTrace(boxTrace, ensembleData, options.highlightedRealization);
    }
    traces.push(boxTrace);
    const highlightedValue = findHighlightedValue(ensembleData, options.highlightedRealization);
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        traces.push(
            ...createQuantileAndMeanMarkerTraces(
                ensembleData.values,
                verticalPosition,
                ensembleData.ensembleColor,
                highlightedValue === null ? 1 : DIMMED_OPACITY,
            ),
        );
    }
    if (highlightedValue !== null && options.highlightedRealization !== null) {
        traces.push(
            createHighlightMarkerTrace(
                ensembleData,
                highlightedValue,
                options.highlightedRealization,
                verticalPosition,
            ),
        );
    }
    return traces;
}
function generateHistogramTraces(
    ensembleData: EnsembleParameterRealizationsAndValues,
    options: TraceGenerationOptions,
    sharedBins: HistogramBins | null,
): Data[] {
    const { showPercentilesAndMeanLines } = options;
    const traces: Data[] = [];
    // Add main histogram trace
    const histogramTrace = createHistogramTrace(ensembleData, options.highlightedRealization, sharedBins);
    traces.push(histogramTrace);
    // Add percentile and mean markers if enabled
    if (showPercentilesAndMeanLines) {
        const yPosition = 1;
        traces.push(...createQuantileAndMeanMarkerTraces(ensembleData.values, yPosition, ensembleData.ensembleColor));
    }
    return traces;
}
