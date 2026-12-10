import type { BarData, Dash, HistogramData, ScatterData } from "plotly.js";

import { makeHistogramBins, makeHistogramTrace, type HistogramBins } from "@modules/_shared/histogram";
import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics } from "@modules/_shared/utils/math/statistics";
import {
    DIMMED_OPACITY,
    HIGHLIGHTED_BORDER_WIDTH,
    getValuesOfHighlightedRealization,
} from "@modules/_shared/utils/plotly/realizationHighlight";

const HIGHLIGHTED_BIN_OPACITY = 1;
const NON_HIGHLIGHTED_BIN_OPACITY = 0.7;

type HistogramTrace = Partial<HistogramData> & { type: "histogram" };
type ScatterTrace = Partial<ScatterData> & { type: "scatter" };
type BarTrace = Partial<BarData> & { type: "bar" };

export type PlotlyHistogramTracesOptions = {
    title: string;
    values: number[];
    realizations: number[];
    resultName: string;
    color: string;
    numBins: number;
    showStatisticalMarkers: boolean;
    showRealizationPoints: boolean;
    showStatisticalLabels: boolean;
    showPercentageInBar: boolean;
    highlightedRealization: number | null;
    /** Bins to use for the highlighted bar histogram, as Plotly shares the first trace's bins. */
    sharedBins?: HistogramBins | null;
};
export function makePlotlyHistogramTraces({
    title,
    values,
    realizations,
    resultName,
    color,
    numBins,
    showStatisticalMarkers,
    showRealizationPoints,
    showStatisticalLabels,
    showPercentageInBar,
    highlightedRealization,
    sharedBins,
}: PlotlyHistogramTracesOptions): (HistogramTrace | BarTrace | ScatterTrace)[] {
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return [];
    }
    const data: (HistogramTrace | BarTrace | ScatterTrace)[] = [];

    const baseOpacity = showStatisticalMarkers ? 0.8 : 1;
    const highlightedValues = getValuesOfHighlightedRealization(values, realizations, highlightedRealization);

    let histogram: HistogramTrace | BarTrace;
    // Mixing bar and histogram traces breaks stacking, so all entries are bars while a realization is highlighted
    if (highlightedRealization !== null) {
        histogram = makeHistogramBarTraceWithHighlightedBins({
            allValues: finiteValues,
            highlightedValues,
            numBins,
            title,
            color,
            baseOpacity,
            showPercentageInBar,
            highlightedRealization,
            sharedBins: sharedBins ?? makeHistogramBins(finiteValues, numBins),
        });
    } else {
        histogram = makeHistogramTrace({
            xValues: finiteValues,
            numBins: numBins,
            color,
            showPercentageInBar,
            opacity: baseOpacity,
        });
        histogram.hovertemplate = `<b>${title}</b><br>Range: %{x}<br>Percentage: %{y:.2f}%<extra></extra>`;
    }

    histogram.name = title;
    histogram.showlegend = true;

    if (showStatisticalMarkers) {
        const statisticLines = createStatisticLinesForHistogram(
            finiteValues,
            title,
            color,
            numBins,
            resultName,
            showStatisticalLabels,
        );
        data.push(...statisticLines);
    }
    data.push(histogram);
    if (showRealizationPoints) {
        const rugTrace = createRugTraceForHistogram(values, realizations, title, color, highlightedRealization);
        data.push(rugTrace);
    }

    return data;
}

/**
 * Creates vertical lines for P10, Mean, and P90 on histogram plots
 */
function createStatisticLinesForHistogram(
    xValues: number[],
    title: string,
    color: string,
    numBins: number,
    resultName: string,
    showLabels: boolean,
): ScatterTrace[] {
    const stats = computeStatistics(xValues);
    const { p10, p90, mean, min, max } = stats;

    // Calculate histogram bins to find max percentage
    const xMin = min;
    const xMax = max;
    const range = xMax - xMin;
    const binSize = range / numBins;

    const binCounts = new Array(numBins).fill(0);
    xValues.forEach(function countValueInBin(value) {
        const binIndex = binSize === 0 ? 0 : Math.min(Math.floor((value - xMin) / binSize), numBins - 1);
        binCounts[binIndex]++;
    });

    const totalCount = xValues.length;
    const binPercentages = binCounts.map((count) => (count / totalCount) * 100);
    const maxPercentage = Math.max(...binPercentages);
    const lineHeight = maxPercentage * 1.05;

    function createLine(value: number, label: string, dash: Dash): ScatterTrace {
        const trace: ScatterTrace = {
            x: [value, value],
            y: [0, lineHeight],
            type: "scatter" as const,
            mode: showLabels ? "text+lines" : "lines",
            line: { color, width: 4, dash },
            showlegend: false,
            name: label,
            hovertemplate: `<b>${title}</b><br><b>${label}</b><br>${resultName}: ${formatInplaceVolumesValue(value)}<extra></extra>`,
        };

        if (showLabels) {
            trace.text = ["", `${label}: ${formatInplaceVolumesValue(value)}`];
            trace.textposition = "top center";
            trace.textfont = { color: "black", size: 11 };
        }

        return trace;
    }

    return [createLine(p10, "P10", "dash"), createLine(mean, "Mean", "solid"), createLine(p90, "P90", "dash")];
}
/**
 * Creates a rug trace showing individual realization points
 */
function createRugTraceForHistogram(
    xValues: number[],
    realizations: number[],
    title: string,
    color: string,
    highlightedRealization: number | null,
): ScatterTrace {
    const isHighlighted = (i: number) => highlightedRealization !== null && realizations[i] === highlightedRealization;
    const hasHighlighted = realizations.includes(highlightedRealization ?? NaN);
    return {
        x: xValues,
        y: new Array(xValues.length).fill(-2),
        type: "scatter",
        mode: "markers",
        marker: {
            color,
            symbol: "line-ns-open",
            line: {
                width: xValues.map((_, i) => (isHighlighted(i) ? 3 : 1)),
                color,
            },
            size: xValues.map((_, i) => (isHighlighted(i) ? 14 : 10)),
            opacity: xValues.map((_, i) => {
                if (!hasHighlighted) {
                    return 0.6;
                }
                return isHighlighted(i) ? 1 : DIMMED_OPACITY;
            }),
        },
        showlegend: false,
        name: "Realizations",
        customdata: realizations,
        hovertemplate: `<b>${title}</b><br>Value: %{x}<br>Realization: %{customdata}<extra></extra>`,
    };
}

/**
 * A histogram drawn as bars, to style the bins holding the highlighted realization. Plotly places, groups and
 * stacks these like the bars of its own histograms.
 */
function makeHistogramBarTraceWithHighlightedBins(options: {
    allValues: number[];
    highlightedValues: number[];
    numBins: number;
    title: string;
    color: string;
    baseOpacity: number;
    showPercentageInBar: boolean;
    highlightedRealization: number;
    sharedBins: HistogramBins;
}): BarTrace {
    const { allValues, highlightedValues, title, color, baseOpacity, showPercentageInBar, sharedBins: bins } = options;
    const getBinIndex = (value: number) => (bins.size === 0 ? 0 : Math.floor((value - bins.start) / bins.size));

    // Like Plotly, extend the shared bins to cover values outside the first trace's range
    const allIndices = allValues.map(getBinIndex);
    const firstIndex = allIndices.reduce((min, i) => Math.min(min, i), Infinity);
    const lastIndex = allIndices.reduce((max, i) => Math.max(max, i), -Infinity);
    const binCounts = new Array<number>(lastIndex - firstIndex + 1).fill(0);
    for (const index of allIndices) {
        binCounts[index - firstIndex]++;
    }
    const percentages = binCounts.map((count) => (count / allValues.length) * 100);
    const highlightedBins = new Set(highlightedValues.map((value) => getBinIndex(value) - firstIndex));
    const isHighlighted = (binIndex: number) => highlightedBins.has(binIndex);

    const hovertemplate = percentages.map((percentage, binIndex) => {
        const left = bins.start + (binIndex + firstIndex) * bins.size;
        const range = `${formatInplaceVolumesValue(left)} - ${formatInplaceVolumesValue(left + bins.size)}`;
        const highlightLine = isHighlighted(binIndex)
            ? `<br><b>Realization ${options.highlightedRealization}</b> is in this bin`
            : "";
        return `<b>${title}</b><br>Range: ${range}<br>Percentage: ${percentage.toFixed(2)}%${highlightLine}<extra></extra>`;
    });

    const trace: BarTrace = {
        x: percentages.map((_, binIndex) => bins.start + (binIndex + firstIndex + 0.5) * bins.size),
        y: percentages,
        type: "bar",
        marker: {
            color,
            opacity: percentages.map((_, binIndex) => {
                if (highlightedBins.size === 0) return baseOpacity;
                return isHighlighted(binIndex) ? HIGHLIGHTED_BIN_OPACITY : NON_HIGHLIGHTED_BIN_OPACITY;
            }),
            line: {
                color: "black",
                width: percentages.map((_, binIndex) => (isHighlighted(binIndex) ? HIGHLIGHTED_BORDER_WIDTH : 1)),
            },
        },
        hovertemplate,
    };
    if (showPercentageInBar) {
        trace.texttemplate = "%{y:.1f}%";
        trace.textposition = "outside";
    }
    return trace;
}
