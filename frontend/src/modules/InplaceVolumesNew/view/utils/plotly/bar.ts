import { sortBy } from "lodash-es";
import type { BarData, Dash, ScatterData } from "plotly.js";

import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { BarSortBy } from "@modules/_shared/InplaceVolumes/plotOptions";
import { computeStatistics, type Statistics } from "@modules/_shared/utils/math/statistics";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotStatistic,
} from "@modules/InplaceVolumesNew/typesAndEnums";

export { BarSortBy };
export const MAX_LABELS_FOR_BARS = 20;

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

export type PlotlyBarTracesOptions = {
    title: string;
    yValues: number[];
    xValues: (string | number)[];
    resultName: string;
    selectorName: string;
    color: string;
    barSortBy: BarSortBy;
    showStatisticalMarkers: boolean;
    selectedStatistics?: readonly PlotStatistic[];
};
export function makePlotlyBarTraces({
    title,
    yValues,
    xValues,
    resultName,
    selectorName,
    color,
    barSortBy,
    showStatisticalMarkers,
    selectedStatistics = PLOT_STATISTICS_DISPLAY_ORDER,
}: PlotlyBarTracesOptions): (Partial<BarData> | Partial<ScatterData>)[] {
    const data: (Partial<BarData> | Partial<ScatterData>)[] = [];

    // Aggregate data by x-value(group category), and calculate mean of y-values (response) for each unique x.
    // This is safe because the backend always returned data summed over realizations for each group.
    // Thus the mean calculation will be the ensemble mean for each group.
    const aggregatedSums = new Map<string | number, number>();
    const counts = new Map<string | number, number>();

    xValues.forEach((x, i) => {
        const currentSum = aggregatedSums.get(x) || 0;
        const currentCount = counts.get(x) || 0;
        aggregatedSums.set(x, currentSum + yValues[i]);
        counts.set(x, currentCount + 1);
    });
    const dataPoints = Array.from(aggregatedSums.entries()).map(([x, sum]) => ({
        x,
        y: sum / (counts.get(x) || 1),
    }));

    const sortedPoints = sortBarPlotData(dataPoints, barSortBy);

    // Extract sorted x and y values
    const sortedXValues = sortedPoints.map((p) => p.x);
    const sortedYValues = sortedPoints.map((p) => p.y);

    // Custom hover text
    const hoverText = sortedPoints.map(
        (p) =>
            `<b>${title}</b><br><b>${selectorName}:</b> ${p.x}<br><b>${resultName}:</b> ${formatInplaceVolumesValue(Number(p.y))}<extra></extra>`,
    );

    const showText = sortedXValues.length <= MAX_LABELS_FOR_BARS;

    data.push({
        x: sortedXValues,
        y: sortedYValues,
        name: title,
        type: "bar",
        marker: {
            color,
            opacity: 0.8,
        },
        text: showText ? sortedYValues.map((v) => formatInplaceVolumesValue(v)) : undefined,
        textposition: showText ? "inside" : undefined,
        textfont: showText ? { color: "black", size: 12 } : undefined,
        hovertemplate: hoverText,
    });

    const activeStatistics = showStatisticalMarkers ? orderPlotStatistics(selectedStatistics) : [];
    if (activeStatistics.length > 0 && sortedXValues.length > 0) {
        const statisticLines = createStatisticLinesForBarPlot(
            sortedYValues,
            sortedXValues,
            title,
            color,
            resultName,
            activeStatistics,
        );
        data.push(...statisticLines);
    }

    return data;
}

/**
 * Creates horizontal lines for the selected statistics on bar plots
 */
function createStatisticLinesForBarPlot(
    yValues: number[],
    xValues: (string | number)[],
    title: string,
    color: string,
    resultName: string,
    selectedStatistics: readonly PlotStatistic[],
): Partial<ScatterData>[] {
    const stats = computeStatistics(yValues);

    const xStart = xValues[0];
    const xEnd = xValues[xValues.length - 1];

    return selectedStatistics.map((statistic) => {
        const value = stats[STATISTIC_TO_FIELD[statistic]];
        const label = PLOT_STATISTIC_LABELS[statistic];
        return {
            x: [xStart, xEnd],
            y: [value, value],
            type: "scatter" as const,
            mode: "lines" as const,
            line: { color, width: 3, dash: STATISTIC_TO_DASH[statistic] },
            showlegend: false,
            name: label,
            hovertemplate: `<b>${title}</b><br><b>${label}</b><br>${resultName}: ${formatInplaceVolumesValue(value)}<extra></extra>`,
        };
    });
}
function sortBarPlotData<T extends { x: string | number; y: string | number }>(
    dataPoints: T[],
    barSortBy: BarSortBy,
): T[] {
    if (barSortBy === BarSortBy.Xvalues) {
        // Sort by x values (ascending)
        return sortBy(dataPoints, (point) => {
            // Handle both string and numeric values
            return typeof point.x === "string" ? point.x.toLowerCase() : point.x;
        });
    } else {
        // Sort by y values (descending)
        return sortBy(dataPoints, (point) => -Number(point.y));
    }
}
