import { makeTimeSeriesLine, type TimeSeriesPlotData } from "./timeSeriesPlotData";

export type LineTraceData = {
    timestampsMsUtc: number[];
    values: number[];
    name: string;
    hoverTemplate?: string;
    legendGroup?: string;
    lineShape: "linear" | "spline" | "hv" | "vh" | "hvh" | "vhv";
    lineDash: "dash" | "dot" | "dashdot" | "solid" | "longdash";
    showLegend: boolean;
    lineColor: string;
    lineWidth: number;
    type?: "scatter" | "scattergl";
};

/**
    Utility function for creating a generic line trace from timestamps and values.
 */
export function createLineTrace(data: LineTraceData): Partial<TimeSeriesPlotData> {
    return {
        ...makeTimeSeriesLine(data.type ?? "scatter", {
            color: data.lineColor,
            width: data.lineWidth,
            dash: data.lineDash,
            shape: data.lineShape,
        }),
        mode: "lines",
        x: data.timestampsMsUtc,
        y: data.values,
        name: data.name,
        showlegend: data.showLegend,
        hovertemplate: data.hoverTemplate,
        legendgroup: data.legendGroup,
    };
}

/**
    Utility function for creating a legend trace with empty x and y values.

    The trace is linked with a legend group, and can be placed at a specific subplot by xaxis and yaxis.
 */
export type CreateLegendTraceOptions = {
    name: string;
    legendGroup: string;
    color: string;
    legendRank?: number;
    yaxis?: string;
    xaxis?: string;
    includeMarkers?: boolean;
    lineWidth?: number;
    lineDash?: "solid" | "dash" | "dot" | "dashdot" | "longdash";
    type?: "scatter" | "scattergl";
};
export function createLegendTrace({
    name,
    legendGroup,
    color,
    legendRank,
    yaxis,
    xaxis,
    includeMarkers = false,
    lineWidth,
    lineDash,
    type = "scatter",
}: CreateLegendTraceOptions): Partial<TimeSeriesPlotData> {
    return {
        ...makeTimeSeriesLine(type, { color: color, width: lineWidth, dash: lineDash }),
        name: name,
        x: [null],
        y: [null],
        legendgroup: legendGroup,
        showlegend: true,
        visible: true,
        mode: includeMarkers ? "lines+markers" : "lines",
        marker: { color: color },
        legendrank: legendRank,
        yaxis: yaxis,
        xaxis: xaxis,
    };
}
