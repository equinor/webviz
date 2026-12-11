import type { ScatterData, ViolinData } from "plotly.js";

import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics, type Statistics } from "@modules/_shared/utils/math/statistics";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotStatistic,
} from "@modules/InplaceVolumesNew/typesAndEnums";

const STATISTIC_MARKER_STYLE: Record<
    PlotStatistic,
    { symbol: NonNullable<ScatterData["marker"]>["symbol"]; size: number }
> = {
    [PlotStatistic.MEAN]: { symbol: "diamond", size: 9 },
    [PlotStatistic.P90]: { symbol: "x", size: 10 },
    [PlotStatistic.P50]: { symbol: "circle", size: 8 },
    [PlotStatistic.P10]: { symbol: "x", size: 10 },
};

const STATISTIC_TO_FIELD: Record<PlotStatistic, keyof Statistics> = {
    [PlotStatistic.MEAN]: "mean",
    [PlotStatistic.P90]: "p90",
    [PlotStatistic.P50]: "p50",
    [PlotStatistic.P10]: "p10",
};

const LABEL_OVERLAP_RANGE_FRACTION = 0.12;

export type PlotlyDensityTracesOptions = {
    title: string;
    values: number[];
    realizations: number[];
    color: string;
    resultName: string;
    showRealizationPoints: boolean;
    showStatisticalMarkers: boolean;
    selectedStatistics?: readonly PlotStatistic[];
    showStatisticalLabels: boolean;
};
export function makePlotlyDensityTraces({
    title,
    values,
    realizations,
    color,
    resultName,
    showRealizationPoints,
    showStatisticalMarkers,
    selectedStatistics = PLOT_STATISTICS_DISPLAY_ORDER,
    showStatisticalLabels,
}: PlotlyDensityTracesOptions): (Partial<ViolinData> | Partial<ScatterData>)[] {
    const data: (Partial<ViolinData> | Partial<ScatterData>)[] = [];
    const activeStatistics = showStatisticalMarkers ? orderPlotStatistics(selectedStatistics) : [];

    data.push({
        x: values,
        name: title,
        type: "violin",
        marker: { color },
        side: "positive",
        y0: 0,
        orientation: "h",
        spanmode: "hard",
        meanline: { visible: activeStatistics.length === 0 },
        customdata: realizations,
        hovertemplate: `<b>${title}</b><br>Value: %{x}<br>Realization: %{customdata}<extra></extra>`,
        // KDE hovers ignore the template; they name the trace via hoverinfo, uncut for long case names.
        hoveron: "points+kde",
        hoverinfo: "x+name",
        hoverlabel: { namelength: -1 },
        points: showRealizationPoints ? "all" : false,
        pointpos: -0.3,
        jitter: 0.1,
    });

    if (activeStatistics.length > 0) {
        data.push(
            ...createStatisticMarkersForDistribution(
                values,
                title,
                color,
                resultName,
                showStatisticalLabels,
                activeStatistics,
            ),
        );
    }

    return data;
}

/**
 * Creates markers at y=0 for the selected statistics on distribution plots.
 */
function createStatisticMarkersForDistribution(
    values: number[],
    title: string,
    color: string,
    resultName: string,
    showLabels: boolean,
    selectedStatistics: readonly PlotStatistic[],
): Partial<ScatterData>[] {
    const stats = computeStatistics(values);
    const range = stats.max - stats.min;

    // On symmetric distributions Mean and P50 sit at nearly the same x; put P50's label below y=0 so they don't collide.
    const placeP50LabelBelow =
        showLabels &&
        selectedStatistics.includes(PlotStatistic.MEAN) &&
        selectedStatistics.includes(PlotStatistic.P50) &&
        (range === 0 || Math.abs(stats.mean - stats.p50) < range * LABEL_OVERLAP_RANGE_FRACTION);

    return selectedStatistics.map((statistic) => {
        const value = stats[STATISTIC_TO_FIELD[statistic]];
        const label = PLOT_STATISTIC_LABELS[statistic];
        const { symbol, size } = STATISTIC_MARKER_STYLE[statistic];
        const formattedValue = formatInplaceVolumesValue(value);

        return {
            x: [value],
            y: [0],
            type: "scatter" as const,
            mode: showLabels ? "text+markers" : "markers",
            marker: { color, size, symbol },
            showlegend: false,
            name: label,
            text: [`${label}: ${formattedValue}`],
            textposition: statistic === PlotStatistic.P50 && placeP50LabelBelow ? "bottom center" : "top center",
            textfont: showLabels ? { color: "black", size: 11 } : undefined,
            hovertemplate: `<b>${title}</b><br><b>${label}</b><br>${resultName}: ${formattedValue}<extra></extra>`,
        };
    });
}
