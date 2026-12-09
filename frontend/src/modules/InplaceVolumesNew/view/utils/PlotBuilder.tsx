import type React from "react";

import type { LayoutAxis } from "plotly.js";

import { Plot } from "@modules/_shared/components/Plot";
import type { Figure, MakeSubplotOptions } from "@modules/_shared/Figure";
import { calcNumRowsAndCols, CoordinateDomain, makeSubplots } from "@modules/_shared/Figure";
import { HistogramType } from "@modules/_shared/histogram";
import { PlotType } from "@modules/InplaceVolumesNew/typesAndEnums";

import type { ColorEntry, GroupedTableData } from "./GroupedTableData";
import { hideRepeatedLegendEntries, type PlotTrace } from "./plotComponentUtils";
import { computeSubplotXAxisSpacing } from "./subplotSpacing";

export type PlotFunction = (colorEntries: ColorEntry[], subplotLabel: string) => PlotTrace[];

export type PlotBuilderOptions = Pick<
    MakeSubplotOptions,
    "horizontalSpacing" | "showGrid" | "margin" | "sharedXAxes" | "sharedYAxes"
>;

const LEGEND_MAX_HEIGHT_FRACTION = 0.15;
const X_TICK_ANGLE = 35;
const DEFAULT_TICK_FONT_SIZE = 12;
// Plotly's axis title font is 1.2x the layout font (12px).
const AXIS_TITLE_FONT_SIZE = 14;
const DEFAULT_AXIS_TITLE_STANDOFF = 10;

export class PlotBuilder {
    private _groupedData: GroupedTableData;
    private _plotFunction: PlotFunction;
    private _axesOptions: { x: Partial<LayoutAxis> | null; y: Partial<LayoutAxis> | null } = { x: null, y: null };
    private _numberFormatAxisOptions: { x: Partial<LayoutAxis>; y: Partial<LayoutAxis> } = { x: {}, y: {} };
    private _highlightedSubPlotNames: string[] = [];
    private _histogramType: HistogramType | null = null;
    private _plotType: PlotType | null = null;
    private _showLegend = true;
    private _uiRevision: string | null = null;

    constructor(groupedData: GroupedTableData, plotFunction: PlotFunction) {
        this._groupedData = groupedData;
        this._plotFunction = plotFunction;
    }

    setXAxisOptions(options: Partial<LayoutAxis>): void {
        this._axesOptions.x = options;
    }

    setYAxisOptions(options: Partial<LayoutAxis>): void {
        this._axesOptions.y = options;
    }

    setXAxisNumberFormatOptions(options: Partial<LayoutAxis>): void {
        this._numberFormatAxisOptions.x = options;
    }

    setYAxisNumberFormatOptions(options: Partial<LayoutAxis>): void {
        this._numberFormatAxisOptions.y = options;
    }

    setHistogramType(histogramType: HistogramType): void {
        this._histogramType = histogramType;
    }

    setPlotType(plotType: PlotType): void {
        this._plotType = plotType;
    }

    setShowLegend(showLegend: boolean): void {
        this._showLegend = showLegend;
    }

    setHighlightedSubPlots(subPlotNames: string[]): void {
        this._highlightedSubPlotNames = subPlotNames;
    }

    /** Zoom and pan are kept while this stays the same, and reset when it changes. */
    setUiRevision(uiRevision: string): void {
        this._uiRevision = uiRevision;
    }

    private updateLayout(figure: Figure, hideXTickLabels: boolean, hasSubplotWithMultipleTraces: boolean) {
        const numRows = figure.getNumRows();
        const numCols = figure.getNumColumns();
        const numSubplots = this._groupedData.getNumSubplots();
        // Numeric tick labels at a subplot's side would push the side margins and shift all subplots on every zoom step.
        // Rotated category labels need the side margins. The types lack Plotly's flag-list form.
        const automargin = this._axesOptions.x?.type === "category" ? true : ("height" as unknown as boolean);
        const xAxisOverrides: Partial<LayoutAxis> = { automargin };
        if (hideXTickLabels) {
            xAxisOverrides.showticklabels = false;
            const title = this._axesOptions.x?.title;
            if (title?.text) {
                xAxisOverrides.title = { ...title, text: `${title.text}<br>(hover to see values)` };
            }
        }

        for (let row = 1; row <= numRows; row++) {
            for (let col = 1; col <= numCols; col++) {
                const axisIndex = figure.getAxisIndex(row, col);
                const yAxisKey = `yaxis${axisIndex}`;
                const xAxisKey = `xaxis${axisIndex}`;

                const oldLayout = figure.makeLayout();
                // @ts-expect-error - Ignore string type of xAxisKey for oldLayout[xAxisKey]
                const oldXAxis = oldLayout[xAxisKey];
                // @ts-expect-error - Ignore string type of yAxisKey for oldLayout[yAxisKey]
                const oldYAxis = oldLayout[yAxisKey];

                const xAxis: Partial<LayoutAxis> = {
                    ...oldXAxis,
                    ...this._numberFormatAxisOptions.x,
                    ...this._axesOptions.x,
                    ...xAxisOverrides,
                };
                // A title between two subplot rows runs into the subplot below.
                const hasSubplotBelow = row * numCols + col - 1 < numSubplots;
                if (hasSubplotBelow) {
                    delete xAxis.title;
                }

                figure.updateLayout({
                    [xAxisKey]: xAxis,
                    [yAxisKey]: {
                        ...oldYAxis,
                        ...this._numberFormatAxisOptions.y,
                        ...this._axesOptions.y,
                    },
                });
            }
        }
        if (this._histogramType) {
            figure.updateLayout({
                barmode: this._histogramType,
                // Like Plotly's default for native histograms: grouped traces get a gap between the groups, the other
                // modes none. Set explicitly, as Plotly only defaults to no gap when native histogram traces are present.
                bargap: this._histogramType === HistogramType.Group && hasSubplotWithMultipleTraces ? 0.2 : 0,
            });
        }
        // Anchored to the figure bottom, the legend reserves its own margin below the x axes.
        // Long legends (e.g. many sensitivity cases) scroll instead of shrinking the plots.
        figure.updateLayout({
            legend: { yref: "container", y: 0, yanchor: "bottom", maxheight: LEGEND_MAX_HEIGHT_FRACTION },
        });
        if (!this._showLegend) {
            figure.updateLayout({ showlegend: false });
        }
        if (this._uiRevision !== null) {
            figure.updateLayout({ uirevision: this._uiRevision });
        }
        if (this._plotType === PlotType.BAR) {
            // Force normal legend order for the bar plot.
            // traceorder seems to be overriden when a categoryorder is set.
            figure.updateLayout({
                legend: { traceorder: "normal" },
            });
        }
    }

    /**
     * The x axes' automargin and the legend reserve the space below the bottom row, so `options.margin.b`
     * only needs to add some air.
     */
    build(height: number, width: number, options?: PlotBuilderOptions): React.ReactNode {
        const figure = this.buildFigure(height, width, options ?? {});
        return <Plot layout={figure.makeLayout()} data={figure.makeData()} />;
    }

    private buildFigure(height: number, width: number, options: PlotBuilderOptions): Figure {
        const subplotGroups = this._groupedData.getSubplotGroups();
        const numSubplots = subplotGroups.length;

        if (numSubplots === 0) {
            const figure = makeSubplots({
                numRows: 1,
                numCols: 1,
                height,
                width,
                ...options,
            });
            this.updateLayout(figure, false, false);
            return figure;
        }

        const { numRows, numCols } = calcNumRowsAndCols(numSubplots);

        const traces: { row: number; col: number; trace: PlotTrace }[] = [];
        const subplotTitles: string[] = Array(numRows * numCols).fill("");
        const highlightedSubplots: { row: number; col: number }[] = [];

        for (let row = 1; row <= numRows; row++) {
            for (let col = 1; col <= numCols; col++) {
                const index = (row - 1) * numCols + col - 1;
                if (index >= numSubplots) {
                    continue;
                }

                const subplotGroup = subplotGroups[index];
                subplotTitles[index] = subplotGroup.subplotLabel;

                if (this._highlightedSubPlotNames.includes(subplotGroup.subplotKey)) {
                    highlightedSubplots.push({ row, col });
                }

                const plotDataArr = this._plotFunction(subplotGroup.colorEntries, subplotGroup.subplotLabel);
                for (const plotData of plotDataArr) {
                    traces.push({ row, col, trace: plotData });
                }
            }
        }
        hideRepeatedLegendEntries(traces.map(({ trace }) => trace));

        const xAxisOptions = this._axesOptions.x ?? {};
        const xAxisTitle = xAxisOptions.title;
        const categoryLabels =
            xAxisOptions.type === "category"
                ? traces.flatMap(({ trace }) => ((trace.x ?? []) as unknown[]).map((value) => String(value)))
                : null;
        // Upper bound: the legend shrinks the plot area by at most its max height.
        const numLegendEntries = traces.filter(({ trace }) => trace.showlegend !== false).length;
        const legendHeight = this._showLegend && numLegendEntries > 0 ? LEGEND_MAX_HEIGHT_FRACTION * height : 0;
        // Only category labels are rotated; numeric ticks stay horizontal so the one-line estimate holds.
        const xTickAngle = categoryLabels ? X_TICK_ANGLE : 0;

        const spacing = computeSubplotXAxisSpacing({
            numRows,
            availableHeight: height - (options.margin?.t ?? 0) - (options.margin?.b ?? 0) - legendHeight,
            rowDomainSize: (1 - ((options.margin?.t ?? 0) + (options.margin?.b ?? 0)) / height) / numRows,
            showTickLabels: xAxisOptions.showticklabels !== false,
            categoryLabels,
            tickAngle: xTickAngle,
            tickFontSize: xAxisOptions.tickfont?.size ?? DEFAULT_TICK_FONT_SIZE,
            axisTitle: xAxisTitle?.text
                ? {
                      standoff: xAxisTitle.standoff ?? DEFAULT_AXIS_TITLE_STANDOFF,
                      fontSize: xAxisTitle.font?.size ?? AXIS_TITLE_FONT_SIZE,
                  }
                : null,
        });

        const figure = makeSubplots({
            numRows,
            numCols,
            height,
            width,
            subplotTitles,
            xAxisTickAngle: xTickAngle,
            verticalSpacing: spacing.verticalSpacing,
            ...options,
        });

        for (const { row, col, trace } of traces) {
            figure.addTrace(trace, row, col);
        }

        for (const { row, col } of highlightedSubplots) {
            figure.addShape(
                {
                    type: "rect",
                    line: {
                        color: "blue",
                        width: 1,
                    },
                    x0: 0,
                    x1: 1,
                    y0: 0,
                    y1: 1,
                },
                row,
                col,
                CoordinateDomain.SCENE,
                CoordinateDomain.SCENE,
            );
        }

        const tracesPerSubplot = new Map<string, number>();
        // Only histogram and bar traces are grouped, not e.g. the statistical markers
        for (const { row, col, trace } of traces) {
            if (trace.type !== "histogram" && trace.type !== "bar") continue;
            const key = `${row}-${col}`;
            tracesPerSubplot.set(key, (tracesPerSubplot.get(key) ?? 0) + 1);
        }
        const hasSubplotWithMultipleTraces = [...tracesPerSubplot.values()].some((count) => count > 1);
        this.updateLayout(
            figure,
            !spacing.showTickLabels && xAxisOptions.showticklabels !== false,
            hasSubplotWithMultipleTraces,
        );
        return figure;
    }
}
