import type { Dash, HistogramData, ScatterData } from "plotly.js";

import { makeHistogramTrace } from "@modules/_shared/histogram";
import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics, type Statistics } from "@modules/_shared/utils/math/statistics";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotStatistic,
} from "@modules/InplaceVolumesNew/typesAndEnums";

type HistogramTrace = Partial<HistogramData> & { type: "histogram" };
type ScatterTrace = Partial<ScatterData> & { type: "scatter" };

const STATISTIC_TO_DASH: Record<PlotStatistic, Dash> = {
    [PlotStatistic.MEAN]: "solid",
    [PlotStatistic.P90]: "dash",
    [PlotStatistic.P50]: "dot",
    [PlotStatistic.P10]: "dash",
};

const STATISTIC_TO_FIELD: Record<PlotStatistic, keyof Statistics> = {
    [PlotStatistic.MEAN]: "mean",
    [PlotStatistic.P90]: "p90",
    [PlotStatistic.P50]: "p50",
    [PlotStatistic.P10]: "p10",
};

const LABEL_OVERLAP_RANGE_FRACTION = 0.12;
const STAGGERED_LABEL_HEIGHT_FACTOR = 1.12;

export type PlotlyHistogramTracesOptions = {
    title: string;
    values: number[];
    realizations: number[];
    resultName: string;
    color: string;
    numBins: number;
    showStatisticalMarkers: boolean;
    selectedStatistics?: readonly PlotStatistic[];
    showRealizationPoints: boolean;
    showStatisticalLabels: boolean;
    showPercentageInBar: boolean;
};
export function makePlotlyHistogramTraces({
    title,
    values,
    realizations,
    resultName,
    color,
    numBins,
    showStatisticalMarkers,
    selectedStatistics = PLOT_STATISTICS_DISPLAY_ORDER,
    showRealizationPoints,
    showStatisticalLabels,
    showPercentageInBar,
}: PlotlyHistogramTracesOptions): (HistogramTrace | ScatterTrace)[] {
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return [];
    }
    const data: (HistogramTrace | ScatterTrace)[] = [];
    const activeStatistics = showStatisticalMarkers ? orderPlotStatistics(selectedStatistics) : [];

    const histogram = makeHistogramTrace({
        xValues: finiteValues,
        numBins: numBins,
        color,
        showPercentageInBar,
        opacity: activeStatistics.length > 0 ? 0.6 : 1,
    });

    histogram.name = title;
    histogram.showlegend = true;
    histogram.hovertemplate = `<b>${title}</b><br>Range: %{x}<br>Percentage: %{y:.2f}%<extra></extra>`;

    if (activeStatistics.length > 0) {
        const statisticLines = createStatisticLinesForHistogram(
            finiteValues,
            title,
            color,
            numBins,
            resultName,
            showStatisticalLabels,
            activeStatistics,
        );
        data.push(...statisticLines);
    }
    data.push(histogram);
    if (showRealizationPoints) {
        const rugTrace = createRugTraceForHistogram(values, realizations, title, color);
        data.push(rugTrace);
    }

    return data;
}

/**
 * Creates vertical lines for the selected statistics on histogram plots
 */
function createStatisticLinesForHistogram(
    xValues: number[],
    title: string,
    color: string,
    numBins: number,
    resultName: string,
    showLabels: boolean,
    selectedStatistics: readonly PlotStatistic[],
): ScatterTrace[] {
    const stats = computeStatistics(xValues);
    const { min, max } = stats;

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

    // On symmetric distributions Mean and P50 sit at nearly the same x; raise P50's label so they don't collide.
    const staggerP50Label =
        showLabels &&
        selectedStatistics.includes(PlotStatistic.MEAN) &&
        selectedStatistics.includes(PlotStatistic.P50) &&
        (range === 0 || Math.abs(stats.mean - stats.p50) < range * LABEL_OVERLAP_RANGE_FRACTION);

    return selectedStatistics.map((statistic) => {
        const value = stats[STATISTIC_TO_FIELD[statistic]];
        const label = PLOT_STATISTIC_LABELS[statistic];
        const topY =
            statistic === PlotStatistic.P50 && staggerP50Label ? lineHeight * STAGGERED_LABEL_HEIGHT_FACTOR : lineHeight;
        const trace: ScatterTrace = {
            x: [value, value],
            y: [0, topY],
            type: "scatter" as const,
            mode: showLabels ? "text+lines" : "lines",
            line: { color, width: 4, dash: STATISTIC_TO_DASH[statistic] },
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
    });
}
/**
 * Creates a rug trace showing individual realization points
 */
function createRugTraceForHistogram(
    xValues: number[],
    realizations: number[],
    title: string,
    color: string,
): ScatterTrace {
    return {
        x: xValues,
        y: new Array(xValues.length).fill(-2),
        type: "scatter",
        mode: "markers",
        marker: {
            color,
            symbol: "line-ns-open",
            line: { width: 1, color },
            size: 10,
            opacity: 0.6,
        },
        showlegend: false,
        name: "Realizations",
        customdata: realizations,
        hovertemplate: `<b>${title}</b><br>Value: %{x}<br>Realization: %{customdata}<extra></extra>`,
    };
}
