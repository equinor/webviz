import type { SummaryVectorDateObservation_api } from "@api";
import { DerivedVectorType_api, StatisticFunction_api } from "@api";

import type { FanchartData, FreeLineData, LowHighData, MinMaxData } from "./fanchartPlotting";
import { createFanchartTraces } from "./fanchartPlotting";
import type { LineData, StatisticsData } from "./statisticsPlotting";
import { createStatisticsTraces } from "./statisticsPlotting";
import { makeTimeSeriesLine, type TimeSeriesPlotData } from "./timeSeriesPlotData";

export type LineShape = "linear" | "spline" | "hv" | "vh" | "hvh" | "vhv";

/** Minimal vector properties needed to decide line shape. API vector data types satisfy this structurally. */
export type VectorShapeInfo = {
    isRate: boolean;
    derivedVectorInfo?: { type: DerivedVectorType_api } | null;
};

/** Minimal shape of vector realization data. */
export type VectorRealizationLike = VectorShapeInfo & {
    realization: number;
    timestampsUtcMs: number[];
    values: number[];
};

/** Minimal shape of historical vector data. */
export type VectorHistoricalLike = VectorShapeInfo & {
    timestampsUtcMs: number[];
    values: number[];
};

/** Minimal shape of vector statistic data. */
export type VectorStatisticLike = VectorShapeInfo & {
    timestampsUtcMs: number[];
    valueObjects: { statisticFunction: StatisticFunction_api; values: number[] }[];
};

function isDerivedVectorOfType(vectorData: VectorShapeInfo, type: DerivedVectorType_api): boolean {
    return vectorData.derivedVectorInfo?.type === type;
}

/**
 * Utility function for getting the shape of the trace line for given vector data.
 *
 * Default is "linear", rate vectors are "vh", and custom calculated vectors are "hv".
 */
export function getTraceLineShape(vectorData: VectorShapeInfo): "linear" | "hv" | "vh" {
    if (
        isDerivedVectorOfType(vectorData, DerivedVectorType_api.PER_DAY) ||
        isDerivedVectorOfType(vectorData, DerivedVectorType_api.PER_INTVL)
    ) {
        // Custom calculated vectors valid forward in time
        return "hv";
    }
    if (vectorData.isRate) {
        // Rate vectors are valid backward in time
        return "vh";
    }
    return "linear";
}

/**
    Definition of base options for creating vector realization trace for a vector realization data.
 */
type CreateRealizationTraceBaseOptions = {
    name?: string;
    color: string;
    legendGroup: string;
    hoverTemplate?: string;
    hideTraceNameInHover?: boolean;
    lineShape?: LineShape;
    lineWidth?: number;
    opacity?: number;
    showLegend?: boolean;
    yaxis?: string;
    xaxis?: string;
    type?: "scatter" | "scattergl";
};

/**
    Utility function for creating vector realization trace for a vector realization data object
    for given vector.
 */
export type CreateVectorRealizationTraceOptions = CreateRealizationTraceBaseOptions & {
    vectorRealizationData: VectorRealizationLike;
};
export function createVectorRealizationTrace({
    vectorRealizationData,
    name,
    color,
    legendGroup,
    hoverTemplate = "",
    hideTraceNameInHover = false,
    lineShape = "linear",
    lineWidth = 1,
    opacity,
    showLegend = false,
    yaxis = "y",
    xaxis = "x",
    type = "scatter",
}: CreateVectorRealizationTraceOptions): Partial<TimeSeriesPlotData> {
    // TODO:
    // - type: "scattergl" or "scatter"? Maximum 8 WebGL contexts in Chrome gives issues?
    //         "scattergl" hides traces when zooming and panning for Ruben on work computer.

    // Empty <extra></extra> hides the trace name in hover info, and must be last in the template
    const hoverTemplateEnd = hideTraceNameInHover ? "<extra></extra>" : "";
    const realizationHoverTemplate = `${hoverTemplate}Realization: ${vectorRealizationData.realization}${hoverTemplateEnd}`;

    return {
        x: vectorRealizationData.timestampsUtcMs,
        y: vectorRealizationData.values,
        ...makeTimeSeriesLine(type, { width: lineWidth, color: color, shape: lineShape }),
        opacity: opacity,
        mode: "lines",
        hovertemplate: realizationHoverTemplate,
        name: name,
        legendgroup: legendGroup,
        showlegend: vectorRealizationData.realization === 0 && showLegend ? true : false,
        yaxis: yaxis,
        xaxis: xaxis,
    };
}

/**
    Utility function for creating vector realization traces for an array of vector realization data
    for given vector.
 */
export type CreateVectorRealizationTracesOptions = CreateRealizationTraceBaseOptions & {
    vectorRealizationsData: VectorRealizationLike[];
};
export function createVectorRealizationTraces({
    vectorRealizationsData: vectorRealizationDataArray,
    name,
    color,
    legendGroup,
    hoverTemplate = "",
    hideTraceNameInHover,
    lineShape = "linear",
    lineWidth,
    opacity,
    showLegend = false,
    yaxis = "y",
    xaxis = "x",
    type = "scatter",
}: CreateVectorRealizationTracesOptions): Partial<TimeSeriesPlotData>[] {
    return vectorRealizationDataArray.map((realization) => {
        return createVectorRealizationTrace({
            vectorRealizationData: realization,
            name,
            color,
            legendGroup,
            hoverTemplate,
            hideTraceNameInHover,
            lineShape,
            lineWidth,
            opacity,
            showLegend,
            yaxis,
            xaxis,
            type,
        });
    });
}

/**
    Utility function for creating trace for historical vector data
 */
export type CreateHistoricalVectorTraceOptions = {
    vectorHistoricalData: VectorHistoricalLike;
    color?: string;
    yaxis?: string;
    xaxis?: string;
    showLegend?: boolean;
    type?: "scatter" | "scattergl";
    lineShape?: LineShape;
    lineWidth?: number;
    name?: string;
    legendRank?: number;
};
export function createHistoricalVectorTrace({
    vectorHistoricalData,
    color = "black",
    yaxis = "y",
    xaxis = "x",
    showLegend = false,
    type = "scatter",
    lineShape = "linear",
    lineWidth,
    name: name,
    legendRank,
}: CreateHistoricalVectorTraceOptions): Partial<TimeSeriesPlotData> {
    const traceName = name ? name : "History";
    const hoverText = name ? `History: ${name}` : "History";
    return {
        ...makeTimeSeriesLine(type, { shape: lineShape, color: color, width: lineWidth }),
        mode: "lines",
        name: traceName,
        x: vectorHistoricalData.timestampsUtcMs,
        y: vectorHistoricalData.values,
        hovertext: hoverText,
        hoverinfo: "y+x+text",
        showlegend: showLegend,
        legendgroup: "History",
        legendrank: legendRank,
        yaxis: yaxis,
        xaxis: xaxis,
    };
}

/**
    Utility function for creating traces for vector observations
 */
export type CreateVectorObservationTraceOptions = {
    vectorObservations: Array<SummaryVectorDateObservation_api>;
    color?: string;
    yaxis?: string;
    xaxis?: string;
    legendGroup?: string;
    showLegend?: boolean;
    name?: string;
    type?: "scatter" | "scattergl";
};
export function createVectorObservationsTraces({
    vectorObservations,
    color = "black",
    yaxis = "y",
    xaxis = "x",
    legendGroup = "Observation",
    showLegend = false,
    name = undefined,
    type = "scatter",
}: CreateVectorObservationTraceOptions): Partial<TimeSeriesPlotData>[] {
    // NB: "scattergl" does not include "+/- error" in the hover template `(%{x}, %{y})`, "scatter" does.

    const traceName = name ? `Observation<br>${name}` : "Observation";
    return vectorObservations.map((observation) => {
        const hoverText = observation.label;
        let hoverData = `(%{x}, %{y})<br>`;

        if (type === "scattergl") {
            hoverData = `(%{x}, %{y} ± ${observation.error})<br>`;
        }

        return {
            name: traceName,
            legendgroup: legendGroup,
            x: [observation.timestamp_utc_ms],
            y: [observation.value],
            marker: { color: color },
            yaxis: yaxis,
            xaxis: xaxis,
            hovertemplate: hoverText ? `${hoverData}${hoverText}` : hoverData,
            showlegend: showLegend,
            type: type,
            error_y: {
                type: "constant",
                value: observation.error,
                visible: true,
            },
        };
    });
}

/**
    Utility function for creating traces representing statistical fanchart for given statistics data.

    The function creates filled transparent area between P10 and P90, and between MIN and MAX, and a free line 
    for MEAN.

    NOTE: P10 and P90, and MIN and MAX are considered to work in pairs, therefore the pairs are neglected if
    only one of the statistics in each pair is present in the data. I.e. P10/P90 is neglected if only P10 or P90
    is presented in the data. Similarly, MIN/MAX is neglected if only MIN or MAX is presented in the data.
 */
export type CreateVectorFanchartTracesOptions = {
    vectorStatisticData: VectorStatisticLike;
    hexColor: string;
    legendGroup: string;
    name?: string;
    yaxis?: string;
    xaxis?: string;
    lineShape?: LineShape;
    hoverTemplate?: string;
    showLegend?: boolean;
    legendRank?: number;
    type?: "scatter" | "scattergl";
};
export function createVectorFanchartTraces({
    vectorStatisticData,
    hexColor,
    legendGroup,
    name = undefined,
    yaxis = "y",
    xaxis = "x",
    lineShape = "linear",
    hoverTemplate = "(%{x}, %{y})<br>",
    showLegend = false,
    type = "scatter",
    legendRank,
}: CreateVectorFanchartTracesOptions): Partial<TimeSeriesPlotData>[] {
    const lowData = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === StatisticFunction_api.P90);
    const highData = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === StatisticFunction_api.P10);
    let lowHighData: LowHighData | undefined = undefined;
    if (lowData && highData) {
        lowHighData = {
            highName: highData.statisticFunction.toString(),
            highData: highData.values,
            lowName: lowData.statisticFunction.toString(),
            lowData: lowData.values,
        };
    }

    const minData = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === StatisticFunction_api.MIN);
    const maxData = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === StatisticFunction_api.MAX);
    let minMaxData: MinMaxData | undefined = undefined;
    if (minData && maxData) {
        minMaxData = {
            maximum: maxData.values,
            minimum: minData.values,
        };
    }

    const meanData = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === StatisticFunction_api.MEAN);
    let meanFreeLineData: FreeLineData | undefined = undefined;
    if (meanData) {
        meanFreeLineData = {
            name: meanData.statisticFunction.toString(),
            data: meanData.values,
        };
    }

    const fanchartData: FanchartData = {
        samples: vectorStatisticData.timestampsUtcMs,
        lowHigh: lowHighData,
        minimumMaximum: minMaxData,
        freeLine: meanFreeLineData,
    };

    return createFanchartTraces({
        data: fanchartData,
        hexColor: hexColor,
        legendGroup: legendGroup,
        name: name,
        lineShape: lineShape,
        showLegend: showLegend,
        hoverTemplate: hoverTemplate,
        legendRank: legendRank,
        yaxis: yaxis,
        xaxis: xaxis,
        type: type,
    });
}

/**
    Utility function for creating traces for statistical lines for given statistics data.

    The function creates lines for P10, P50, P90, MIN, MAX, and MEAN. Solid line for MEAN, various
    dashed lines for the remaining statistics.
 */
export type CreateVectorStatisticsTracesOptions = {
    vectorStatisticData: VectorStatisticLike;
    hexColor: string;
    legendGroup: string;
    name?: string;
    yaxis?: string;
    xaxis?: string;
    lineShape?: LineShape;
    lineWidth?: number;
    hoverTemplate?: string;
    showLegend?: boolean;
    legendRank?: number;
    type?: "scatter" | "scattergl";
};
export function createVectorStatisticsTraces({
    vectorStatisticData,
    hexColor,
    legendGroup,
    name = undefined,
    yaxis = "y",
    xaxis = "x",
    lineShape = "linear",
    lineWidth = 2,
    hoverTemplate = "(%{x}, %{y})<br>",
    showLegend = false,
    type = "scatter",
    legendRank,
}: CreateVectorStatisticsTracesOptions): Partial<TimeSeriesPlotData>[] {
    const lowData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.P90);
    const midData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.P50);
    const highData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.P10);
    const minData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.MIN);
    const maxData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.MAX);
    const meanData = getVectorStatisticLineDataForFunction(vectorStatisticData, StatisticFunction_api.MEAN);

    const statisticsData: StatisticsData = {
        samples: vectorStatisticData.timestampsUtcMs,
        freeLine: meanData,
        minimum: minData ? minData.data : undefined,
        maximum: maxData ? maxData.data : undefined,
        lowPercentile: lowData,
        highPercentile: highData,
        midPercentile: midData,
    };

    return createStatisticsTraces({
        data: statisticsData,
        color: hexColor,
        legendGroup: legendGroup,
        name: name,
        lineShape: lineShape,
        lineWidth: lineWidth,
        showLegend: showLegend,
        hoverTemplate: hoverTemplate,
        legendRank: legendRank,
        yaxis: yaxis,
        xaxis: xaxis,
        type: type,
    });
}

function getVectorStatisticLineDataForFunction(
    vectorStatisticData: VectorStatisticLike,
    statisticFunction: StatisticFunction_api,
): LineData | undefined {
    const valueObject = vectorStatisticData.valueObjects.find((v) => v.statisticFunction === statisticFunction);

    if (!valueObject) {
        return undefined;
    }

    return {
        data: valueObject.values,
        name: statisticFunction.toString(),
    };
}
