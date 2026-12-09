import type { Layout, ScatterData } from "plotly.js";

import type { Size2D } from "@lib/utils/geometry";
import type { Figure } from "@modules/_shared/Figure";
import { makeSubplots } from "@modules/_shared/Figure";
import { linearRegression } from "@modules/_shared/utils/math/linearRegression";

export class ScatterPlotParameterResponseFigure {
    private _figure: Figure;
    private _showTrendline: boolean;

    constructor(wrapperDivSize: Size2D, numCols: number, numRows: number, showTrendline: boolean) {
        this._figure = makeSubplots({
            numRows,
            numCols,
            width: wrapperDivSize.width,
            height: wrapperDivSize.height,
            sharedXAxes: false,
            sharedYAxes: false,
            horizontalSpacing: 0.2 / numCols,
            margin: {
                t: 20,
                r: 20,
                b: 20,
                l: 40,
            },
            showGrid: true,
        });
        this._figure.updateLayout({
            showlegend: false,
            font: {
                family: "Roboto, sans-serif",
                size: 12,
                color: "#333",
            },
        });
        this._showTrendline = showTrendline;
    }
    addSubplot(
        data: scatterPlotParameterResponseData,
        row: number,
        column: number,
        cellIndex: number,
        traceTitle: string,
        highlightedRealization: number | null = null,
    ) {
        const scatterTrace = createPlotlyParameterResponseScatterTrace(data, highlightedRealization);

        this._figure.addTrace(scatterTrace, row, column);

        if (this._showTrendline) {
            const { responseValues, parameterValues } = data;
            const trendLineTrace = createPlotlyTrendLineTrace(parameterValues, responseValues);
            this._figure.addTrace(trendLineTrace, row, column);
        }
        this._figure.updateSubplotTitle(`${traceTitle}`, row, column);
        this.setAxisSettings(cellIndex);
    }
    private setAxisSettings(cellIndex: number) {
        const xAxisKey = `xaxis${cellIndex}` as const;
        const yAxisKey = `yaxis${cellIndex}` as const;
        const layoutPatch: Partial<Layout> = {};
        layoutPatch[xAxisKey] = { zeroline: false };
        layoutPatch[yAxisKey] = { zeroline: false };
        this._figure.updateLayout(layoutPatch);
    }

    makePlotData() {
        return this._figure.makeData();
    }
    makePlotLayout() {
        return this._figure.makeLayout();
    }
}
export type scatterPlotParameterResponseData = {
    responseValues: number[];
    parameterValues: number[];
    realizationValues: number[];
    parameterName: string;
    responseName: string;
    color: string;
};

const DIMMED_MARKER_OPACITY = 0.4;
const HIGHLIGHTED_MARKER_SIZE = 14;

function createPlotlyParameterResponseScatterTrace(
    data: scatterPlotParameterResponseData,
    highlightedRealization: number | null,
): Partial<ScatterData> {
    const markerColor = `${data.color}80`;
    const lineColor = `${data.color}FF`;

    const { responseValues, parameterValues, realizationValues, parameterName, responseName } = data;
    const scatterTrace: Partial<ScatterData> = {
        x: parameterValues,
        y: responseValues,
        mode: "markers",
        type: "scatter",
        marker: {
            symbol: "circle",
            size: 10,
            color: markerColor,
            opacity: 1,
            line: {
                color: lineColor,
                width: 1,
            },
        },

        hovertemplate: `${parameterName} = <b>%{x}</b> <br> ${responseName} = <b>%{y}</b> <br> Realization = <b>%{text}</b> <extra></extra>`,
        hoverlabel: {
            bgcolor: "white",
            font: { size: 12, color: "black" },
        },
        text: realizationValues.map((realization) => realization.toString()),
    };

    const highlightedIndex = highlightedRealization === null ? -1 : realizationValues.indexOf(highlightedRealization);
    if (highlightedIndex >= 0) {
        Object.assign(scatterTrace, {
            selectedpoints: [highlightedIndex],
            selected: { marker: { color: lineColor, size: HIGHLIGHTED_MARKER_SIZE, opacity: 1 } },
            unselected: { marker: { opacity: DIMMED_MARKER_OPACITY } },
        });
    }
    return scatterTrace;
}
function createPlotlyTrendLineTrace(xValues: number[], yValues: number[]): Partial<ScatterData> {
    const { slope, intercept } = linearRegression(xValues, yValues);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const trendlineX = [minX, maxX];
    const trendlineY = [intercept + slope * minX, intercept + slope * maxX];
    return {
        x: trendlineX,
        y: trendlineY,
        mode: "lines",
        type: "scatter",
        name: "Linear Trendline",
        line: {
            color: "black",
            dash: "dash",
            width: 2,
        },
    };
}
