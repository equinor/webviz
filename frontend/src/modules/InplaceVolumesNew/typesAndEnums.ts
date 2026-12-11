import type { InplaceVolumesFilterSettings } from "@framework/types/inplaceVolumesFilterSettings";
import type { BarSortBy, InplaceVolumesPlotOptions } from "@modules/_shared/InplaceVolumes/plotOptions";

export enum PlotType {
    HISTOGRAM = "histogram",
    DISTRIBUTION = "distribution",
    BOX = "box",
    BAR = "bar",
    CONVERGENCE = "convergence",
}

export const plotTypeToStringMapping: Record<PlotType, string> = {
    [PlotType.HISTOGRAM]: "Histogram",
    [PlotType.DISTRIBUTION]: "Distribution",
    [PlotType.BOX]: "Box",
    [PlotType.BAR]: "Bar",
    [PlotType.CONVERGENCE]: "Convergence",
};

export enum PlotStatistic {
    MEAN = "mean",
    P90 = "p90",
    P50 = "p50",
    P10 = "p10",
}

export const PLOT_STATISTICS_DISPLAY_ORDER: readonly PlotStatistic[] = [
    PlotStatistic.MEAN,
    PlotStatistic.P90,
    PlotStatistic.P50,
    PlotStatistic.P10,
];

export const PLOT_STATISTIC_LABELS: Record<PlotStatistic, string> = {
    [PlotStatistic.MEAN]: "Mean",
    [PlotStatistic.P90]: "P90",
    [PlotStatistic.P50]: "P50",
    [PlotStatistic.P10]: "P10",
};

export function orderPlotStatistics(statistics: readonly PlotStatistic[]): PlotStatistic[] {
    const selected = new Set(statistics);
    return PLOT_STATISTICS_DISPLAY_ORDER.filter((statistic) => selected.has(statistic));
}

export type InplaceVolumesFilterSelections = Omit<InplaceVolumesFilterSettings, "allowIndicesValuesIntersection"> & {
    areSelectedTablesComparable: boolean;
};

export type { InplaceVolumesPlotOptions, BarSortBy };
