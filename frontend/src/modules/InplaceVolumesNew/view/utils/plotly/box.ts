import type { BoxData, ScatterData } from "plotly.js";

import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics, type Statistics } from "@modules/_shared/utils/math/statistics";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotStatistic,
} from "@modules/InplaceVolumesNew/typesAndEnums";

type BoxTrace = Partial<BoxData> & { type: "box" };
type MarkerTrace = Partial<ScatterData> & { type: "scatter" };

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

export type PlotlyBoxPlotTracesOptions = {
    title: string;
    values: number[];
    realizations: number[];
    resultName: string;
    color: string;
    showStatisticalMarkers: boolean;
    selectedStatistics?: readonly PlotStatistic[];
    showRealizationPoints: boolean;
};
/**
 * A horizontal box in the category row named `title`.
 */
export function makePlotlyBoxPlotTraces(options: PlotlyBoxPlotTracesOptions): (BoxTrace | MarkerTrace)[] {
    const {
        title,
        values,
        realizations,
        resultName,
        color,
        showStatisticalMarkers,
        selectedStatistics = PLOT_STATISTICS_DISPLAY_ORDER,
        showRealizationPoints,
    } = options;
    const data: (BoxTrace | MarkerTrace)[] = [];

    data.push({
        x: values,
        y: values.map(() => title),
        name: title,
        type: "box",
        orientation: "h",
        marker: { color },
        // Plotly ignores hovertemplate on the box statistics, so use hoverinfo; points get their realization as text.
        hoveron: "boxes+points",
        boxpoints: showRealizationPoints ? "all" : false,
        text: realizations.map((realization) => `Realization: ${realization}`),
        hoverinfo: "x+text+name",
        // Plotly cuts the name tag at 15 characters by default; sensitivity case names are longer.
        hoverlabel: { namelength: -1 },
    });

    const activeStatistics = showStatisticalMarkers ? orderPlotStatistics(selectedStatistics) : [];
    if (activeStatistics.length > 0) {
        data.push(...createQuantileAndMeanMarkerTracesForBoxPlot(title, resultName, values, color, activeStatistics));
    }

    return data;
}

function createQuantileAndMeanMarkerTracesForBoxPlot(
    title: string,
    resultName: string,
    values: number[],
    ensembleColor: string | undefined,
    selectedStatistics: readonly PlotStatistic[],
): MarkerTrace[] {
    const stats = computeStatistics(values);

    return selectedStatistics.map((statistic) => {
        const value = stats[STATISTIC_TO_FIELD[statistic]];
        const label = PLOT_STATISTIC_LABELS[statistic];
        const { symbol, size } = STATISTIC_MARKER_STYLE[statistic];
        return {
            x: [value],
            y: [title],
            type: "scatter" as const,
            name: label,
            hoverinfo: "x+text" as const,
            hovertext: label,
            showlegend: false,
            marker: { color: ensembleColor, symbol, size },
            hovertemplate: `<b>${title}</b><br><b>${label}</b><br>${resultName}: ${formatInplaceVolumesValue(value)}<extra></extra>`,
        };
    });
}
