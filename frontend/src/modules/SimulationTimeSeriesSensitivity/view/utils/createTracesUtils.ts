import type {
    StatisticFunction_api,
    VectorHistoricalData_api,
    VectorRealizationData_api,
    VectorStatisticSensitivityData_api,
} from "@api";
import { DIMMED_TRACE_OPACITY, HIGHLIGHTED_TRACE_LINE_WIDTH } from "@modules/_shared/utils/plotly/realizationHighlight";
import {
    createHistoricalVectorTrace,
    createVectorRealizationTrace,
    getTraceLineShape,
} from "@modules/_shared/utils/vectorTraces/createVectorTracesUtils";
import { createLegendTrace, createLineTrace } from "@modules/_shared/utils/vectorTraces/genericTraceUtils";
import type { TimeSeriesPlotData } from "@modules/_shared/utils/vectorTraces/timeSeriesPlotData";

export type TimeSeriesPlotlyTrace = Partial<TimeSeriesPlotData> & {
    realizationNumber?: number | null;
    legendrank?: number;
    zorder?: number;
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
        const isHighlighted = vec.realization === highlightedRealization;
        const lineWidth = isHighlighted ? HIGHLIGHTED_TRACE_LINE_WIDTH : 1;

        const trace: TimeSeriesPlotlyTrace = createVectorRealizationTrace({
            vectorRealizationData: vec,
            name: `real-${vec.realization}`,
            color,
            lineWidth,
            lineShape: getTraceLineShape(vec),
            legendGroup: sensitivityName,
            opacity: highlightedRealization !== undefined && !isHighlighted ? DIMMED_TRACE_OPACITY : undefined,
            hoverTemplate: `Sensitivity:<b>${sensitivityName}</b><br>Value: %{y} <br>Date: %{x}<br>`,
            hideTraceNameInHover: true,
        });

        if (isHighlighted) {
            trace.zorder = 2;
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

export function createHistoryLineTrace(historicalData: VectorHistoricalData_api): TimeSeriesPlotlyTrace {
    return createHistoricalVectorTrace({
        vectorHistoricalData: historicalData,
        color: "black",
        lineWidth: 2,
        lineShape: getTraceLineShape(historicalData),
        showLegend: true,
    });
}
