import { formatRgb, parse } from "culori";
import type { Dash, ScatterData } from "plotly.js";

import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotStatistic,
} from "@modules/InplaceVolumesNew/typesAndEnums";

const STATISTIC_TO_DASH: Record<PlotStatistic, Dash | undefined> = {
    [PlotStatistic.MEAN]: undefined,
    [PlotStatistic.P90]: "dashdot",
    [PlotStatistic.P50]: "dot",
    [PlotStatistic.P10]: "dash",
};

const STATISTIC_TO_FIELD: Record<PlotStatistic, Exclude<keyof ConvergenceResult, "realization">> = {
    [PlotStatistic.MEAN]: "mean",
    [PlotStatistic.P90]: "p90",
    [PlotStatistic.P50]: "p50",
    [PlotStatistic.P10]: "p10",
};

export type PlotlyConvergenceTracesOptions = {
    title: string;
    realValues: number[];
    resultValues: number[];
    color: string;
    selectedStatistics?: readonly PlotStatistic[];
};
export function makePlotlyConvergenceTraces({
    title,
    realValues,
    resultValues,
    color,
    selectedStatistics = PLOT_STATISTICS_DISPLAY_ORDER,
}: PlotlyConvergenceTracesOptions): Partial<ScatterData>[] {
    const activeStatistics = orderPlotStatistics(selectedStatistics);
    if (activeStatistics.length === 0) {
        return [];
    }

    // Build realization array
    const realizationAndResultArray: RealizationAndResult[] = realValues.map((real, i) => ({
        realization: real,
        resultValue: resultValues[i],
    }));

    const convergenceArr = calcConvergenceArray(realizationAndResultArray);

    // Create light color for fill
    let lightColor = color;
    const rgbColor = parse(color);
    if (rgbColor) {
        rgbColor.alpha = 0.3;
        lightColor = formatRgb(rgbColor);
    }

    const hasP90AndP10 = activeStatistics.includes(PlotStatistic.P90) && activeStatistics.includes(PlotStatistic.P10);
    // Keep one legend entry per series even if Mean is deselected (e.g. P90/P50/P10 only).
    const primaryLegendStatistic = activeStatistics.includes(PlotStatistic.MEAN)
        ? PlotStatistic.MEAN
        : activeStatistics.includes(PlotStatistic.P50)
          ? PlotStatistic.P50
          : activeStatistics[0];

    const xValues = convergenceArr.map((el) => el.realization);

    function createCurveTrace(statistic: PlotStatistic, fillToNextY: boolean): Partial<ScatterData> {
        const field = STATISTIC_TO_FIELD[statistic];
        const label = PLOT_STATISTIC_LABELS[statistic];
        const isPrimaryLegend = statistic === primaryLegendStatistic;
        const dash = STATISTIC_TO_DASH[statistic];

        return {
            x: xValues,
            y: convergenceArr.map((el) => el[field]),
            name: isPrimaryLegend ? title : label,
            type: "scatter",
            showlegend: isPrimaryLegend,
            line: dash ? { color, width: 1, dash } : { color, width: 1 },
            mode: "lines",
            ...(fillToNextY ? { fill: "tonexty" as const, fillcolor: lightColor } : {}),
            hovertemplate: convergenceArr.map(
                (p) =>
                    `${title}</br>Realization: ${p.realization}<br>${label}: ${formatInplaceVolumesValue(Number(p[field]))}<extra></extra>`,
            ),
        };
    }

    // When both P90 and P10 are selected, emit P90 then P10 (with tonexty) so the shaded band spans P90-P10,
    // followed by Mean and/or P50 drawn cleanly on top without breaking the fill.
    if (hasP90AndP10) {
        const data: Partial<ScatterData>[] = [
            createCurveTrace(PlotStatistic.P90, false),
            createCurveTrace(PlotStatistic.P10, true),
        ];
        if (activeStatistics.includes(PlotStatistic.MEAN)) {
            data.push(createCurveTrace(PlotStatistic.MEAN, false));
        }
        if (activeStatistics.includes(PlotStatistic.P50)) {
            data.push(createCurveTrace(PlotStatistic.P50, false));
        }
        return data;
    }

    return activeStatistics.map((statistic) => createCurveTrace(statistic, false));
}
export type RealizationAndResult = {
    realization: number;
    resultValue: number;
};

export type ConvergenceResult = {
    realization: number;
    mean: number;
    p90: number;
    p50: number;
    p10: number;
};

function insertSorted(sortedValues: number[], value: number): void {
    let low = 0;
    let high = sortedValues.length;
    while (low < high) {
        const mid = (low + high) >>> 1;
        if (sortedValues[mid] < value) {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    sortedValues.splice(low, 0, value);
}

function quantileFromSorted(sortedValues: readonly number[], quantile: number): number {
    if (sortedValues.length === 0) {
        return 0;
    }
    if (sortedValues.length === 1) {
        return sortedValues[0];
    }
    const rank = (sortedValues.length - 1) * quantile;
    if (Number.isInteger(rank)) {
        return sortedValues[rank];
    }
    const lowerRank = Math.floor(rank);
    const fraction = rank - lowerRank;
    return sortedValues[lowerRank] * (1 - fraction) + sortedValues[lowerRank + 1] * fraction;
}

export function calcConvergenceArray(realizationAndResultArray: RealizationAndResult[]): ConvergenceResult[] {
    const sortedArray = realizationAndResultArray
        .filter(function hasFiniteResult(sample) {
            return Number.isFinite(sample.resultValue);
        })
        .sort(function compareRealizations(left, right) {
            return left.realization - right.realization;
        });
    const sortedValues: number[] = [];
    const convergenceArray: ConvergenceResult[] = [];
    let sum = 0;
    for (const [index, realizationAndResult] of sortedArray.entries()) {
        insertSorted(sortedValues, realizationAndResult.resultValue);
        sum += realizationAndResult.resultValue;
        const mean = sum / (index + 1);

        // Oil industry convention: P90 is the 10th percentile (low), P50 is median, P10 is the 90th percentile (high).
        const p90 = quantileFromSorted(sortedValues, 0.1);
        const p50 = quantileFromSorted(sortedValues, 0.5);
        const p10 = quantileFromSorted(sortedValues, 0.9);

        convergenceArray.push({
            realization: realizationAndResult.realization,
            mean,
            p90,
            p50,
            p10,
        });
    }

    return convergenceArray;
}
