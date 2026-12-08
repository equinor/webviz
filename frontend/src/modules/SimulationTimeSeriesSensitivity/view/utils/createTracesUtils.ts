import type {
    StatisticFunction_api,
    VectorHistoricalData_api,
    VectorRealizationData_api,
    VectorStatisticSensitivityData_api,
} from "@api";
import {
    createHistoricalVectorTrace,
    createVectorRealizationTrace,
    getTraceLineShape,
} from "@modules/_shared/utils/vectorTraces/createVectorTracesUtils";
import { createLegendTrace, createLineTrace } from "@modules/_shared/utils/vectorTraces/genericTraceUtils";
import type { TimeSeriesPlotData } from "@modules/_shared/utils/vectorTraces/timeSeriesPlotData";

import type { StatisticFunction_api, VectorRealizationData_api, VectorStatisticSensitivityData_api } from "@api";

// Opacity for dimmed realization traces
const DIMMED_REALIZATION_OPACITY = 0.2;

export type TimeSeriesPlotlyTrace = Partial<TimeSeriesPlotData> & {
    realizationNumber?: number | null;
    legendrank?: number;
};

export function createStatisticalLineTraces(
    sensitivityData: VectorStatisticSensitivityData_api[],
    statisticsFunction: StatisticFunction_api,
    color: string,
): TimeSeriesPlotlyTrace[] {
    const traces: TimeSeriesPlotlyTrace[] = [];
    sensitivityData.forEach((aCase) => {
        const statisticObj = aCase.valueObjects.find((obj) => obj.statisticFunction === statisticsFunction);
        if (statisticObj) {
            traces.push(
                createLineTrace({
                    timestampsMsUtc: aCase.timestampsUtcMs,
                    values: statisticObj.values,
                    name: `${aCase.sensitivityName}`,
                    legendGroup: `${aCase.sensitivityName}`,
                    lineShape: getTraceLineShape(aCase),
                    lineDash: "dash",
                    showLegend: false,
                    lineColor: color,
                    lineWidth: 3,
                    hoverTemplate: `Sensitivity:<b>${aCase.sensitivityName}</b> <br> Case: <b>${aCase.sensitivityCase}</b> <br> Value: %{y} <br> Date: %{x}<extra></extra>`,
                }),
            );
        }
    });
    return traces;
}

export function createRealizationLineTraces(
    realizationData: VectorRealizationData_api[],
    sensitivityName: string,
    color: string,
    highlightedRealization?: number | undefined,
): TimeSeriesPlotlyTrace[] {
    const traces: TimeSeriesPlotlyTrace[] = [];
    let highlightedTrace: TimeSeriesPlotlyTrace | null = null;
    realizationData.forEach((vec) => {
        const lineWidth = highlightedRealization === vec.realization ? 3 : 1;
        const isHighlighted = vec.realization === highlightedRealization;

        const trace: TimeSeriesPlotlyTrace = createVectorRealizationTrace({
            vectorRealizationData: vec,
            name: `real-${vec.realization}`,
            legendGroup: sensitivityName,
            lineShape: "linear",
            lineDash: "solid",
            showLegend: false,
            lineColor: color,
            lineWidth: lineWidth,
            opacity: highlightedRealization !== undefined && !isHighlighted ? DIMMED_REALIZATION_OPACITY : undefined,
            hoverTemplate: `Sensitivity:<b>${sensitivityName}</b>  <br> Value: %{y} <br> Date: %{x}<extra></extra>`,
        });

        if (isHighlighted) {
            highlightedTrace = trace;
        } else {
            traces.push(trace);
        }
    });

    if (highlightedTrace) {
        traces.push(highlightedTrace);
    }
    return traces;
}
export function createSensitivityLegendTrace(
    sensitivityName: string,
    color: string,
    lineStyle: "dash" | "solid" = "solid",
): TimeSeriesPlotlyTrace {
    return createLegendTrace({
        name: sensitivityName,
        legendGroup: sensitivityName,
        color: color,
        lineWidth: 3,
        lineDash: lineStyle,
    });
}

export type LineTraceData = {
    timestampsMsUtc: number[];
    values: number[];
    name: string;
    hoverTemplate?: string;
    legendGroup?: string;
    lineShape: "linear" | "spline";
    lineDash: "dash" | "dot" | "dashdot" | "solid";
    showLegend: boolean;
    lineColor: string;
    lineWidth: number;
    opacity?: number;
};
export function createLineTrace(data: LineTraceData): TimeSeriesPlotlyTrace {
    return {
        x: data.timestampsMsUtc,
        y: data.values,
        name: data.name,
        showlegend: data.showLegend,
        hovertemplate: data.hoverTemplate,
        opacity: data.opacity,
        legendgroup: data.legendGroup,
        type: "scatter",
        mode: "lines",
        line: { color: data.lineColor, width: data.lineWidth, dash: data.lineDash, shape: data.lineShape },
    };
}
