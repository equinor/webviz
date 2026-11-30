import type { ScatterData, ScatterglData } from "plotly.js";

export type TimeSeriesPlotData = ScatterData | ScatterglData;

type ScatterLine = Pick<NonNullable<ScatterData["line"]>, "color" | "shape" | "width" | "dash">;
type ScatterglLine = Pick<NonNullable<ScatterglData["line"]>, "color" | "shape" | "width" | "dash">;

export function makeTimeSeriesLine(
    type: "scatter" | "scattergl",
    line: ScatterLine,
): { type: "scatter"; line: ScatterLine } | { type: "scattergl"; line: ScatterglLine } {
    if (type === "scattergl") {
        // WebGL scatter traces do not support the "spline" line shape, fall back to "linear"
        return { type, line: { ...line, shape: line.shape === "spline" ? "linear" : line.shape } };
    }
    return { type, line };
}
