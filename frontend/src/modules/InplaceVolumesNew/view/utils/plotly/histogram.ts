import type { Dash, HistogramData, ScatterData } from "plotly.js";

import { makeHistogramTrace } from "@modules/_shared/histogram";
import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics } from "@modules/_shared/utils/math/statistics";
import { DIMMED_OPACITY } from "@modules/_shared/utils/plotly/realizationHighlight";

type HistogramTrace = Partial<HistogramData> & { type: "histogram" };
type ScatterTrace = Partial<ScatterData> & { type: "scatter" };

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
}: PlotlyHistogramTracesOptions): (HistogramTrace | ScatterTrace)[] {
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return [];
    }
    const data: (HistogramTrace | ScatterTrace)[] = [];

    const baseOpacity = showStatisticalMarkers ? 0.8 : 1;
    const histogram = makeHistogramTrace({
        xValues: finiteValues,
        numBins: numBins,
        color,
        showPercentageInBar,
        opacity: baseOpacity,
    });
    histogram.hovertemplate = `<b>${title}</b><br>Range: %{x}<br>Percentage: %{y:.2f}%<extra></extra>`;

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
