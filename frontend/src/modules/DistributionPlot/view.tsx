import React from "react";

import { Warning } from "@mui/icons-material";
import { useAtomValue } from "jotai";
import type { BarData, Layout, ScatterData } from "plotly.js";

import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import type { ChannelReceiverChannelContent, ChannelReceiverReturnData } from "@framework/types/dataChannnel";
import { KeyKind } from "@framework/types/dataChannnel";
import { useColorSet, useContinuousColorScale } from "@framework/WorkbenchSettings";
import { Tag } from "@lib/components/Tag";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ColorScaleGradientType } from "@lib/utils/ColorScale";
import type { ColorSet } from "@lib/utils/ColorSet";
import type { Size2D } from "@lib/utils/geometry";
import { ContentInfo } from "@modules/_shared/components/ContentMessage";
import { ContentWarning } from "@modules/_shared/components/ContentMessage/contentMessage";
import { Plot } from "@modules/_shared/components/Plot";
import type { Figure } from "@modules/_shared/Figure";
import { makeSubplots } from "@modules/_shared/Figure";
import { makeHistogramTrace } from "@modules/_shared/histogram";
import { formatNumber } from "@modules/_shared/utils/numberFormatting";
import { DIMMED_OPACITY, lightenColor, moveItemAtIndexToEnd } from "@modules/_shared/utils/plotly/realizationHighlight";

import { highlightedRealizationAtom } from "./atoms/dashboardSettingAtoms";
import type { Interfaces } from "./interfaces";
import { BarSortBy, PlotType } from "./typesAndEnums";
import { makeHoverText, makeHoverTextWithColor, makeTitleFromChannelContent } from "./utils/stringUtils";
import { calcTextSize } from "./utils/textSize";

const MAX_NUM_PLOTS = 12;
const DIMMED_RUG_LIGHTNESS = 0.6;
const SCATTER_MARKER_SIZE = 10;
const HIGHLIGHTED_SCATTER_MARKER_SIZE = 14;
const HIGHLIGHTED_COLOR_MAPPED_SCATTER_MARKER_SIZE = 18;

export const View = ({ viewContext, workbenchSettings }: ModuleViewProps<Interfaces>) => {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const plotType = viewContext.useSettingsToViewInterfaceValue("plotType");
    const sharedXAxes = viewContext.useSettingsToViewInterfaceValue("sharedXAxes");
    const sharedYAxes = viewContext.useSettingsToViewInterfaceValue("sharedYAxes");
    const numBins = viewContext.useSettingsToViewInterfaceValue("numBins");
    const orientation = viewContext.useSettingsToViewInterfaceValue("orientation");
    const barSortBy = viewContext.useSettingsToViewInterfaceValue("barSortBy");
    const showRealizationPoints = viewContext.useSettingsToViewInterfaceValue("showRealizationPoints");
    const highlightedRealization = useAtomValue(highlightedRealizationAtom);

    const statusWriter = useStatusWriter(viewContext);
    const colorSet = useColorSet(workbenchSettings);
    const seqColorScale = useContinuousColorScale(workbenchSettings, {
        gradientType: ColorScaleGradientType.Sequential,
    });

    const receiverX = viewContext.useChannelReceiver({
        receiverIdString: "channelX",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });
    const receiverY = viewContext.useChannelReceiver({
        receiverIdString: "channelY",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });
    const receiverColorMapping = viewContext.useChannelReceiver({
        receiverIdString: "channelColorMapping",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });

    statusWriter.setLoading(receiverX.isPending || receiverY.isPending || receiverColorMapping.isPending);

    const content = React.useMemo(() => {
        // Validate X channel (required for all plot types)
        if (!receiverX.channel) {
            return <ChannelNotConnectedMessage displayName={receiverX.displayName} />;
        }
        if (receiverX.channel.contents.length === 0) {
            return <NoDataMessage displayName={receiverX.displayName} />;
        }

        // Validate Y channel (required for scatter plots)
        const needsYChannel = plotType === PlotType.Scatter || plotType === PlotType.ScatterWithColorMapping;
        if (needsYChannel) {
            if (!receiverY.channel) {
                return <ChannelNotConnectedMessage displayName={receiverY.displayName} />;
            }
            if (receiverY.channel.contents.length === 0) {
                return <NoDataMessage displayName={receiverY.displayName} />;
            }
        }

        // Validate color mapping channel (required for scatter with color)
        if (plotType === PlotType.ScatterWithColorMapping) {
            if (!receiverColorMapping.channel) {
                return <ChannelNotConnectedMessage displayName={receiverColorMapping.displayName} />;
            }
            if (receiverColorMapping.channel.contents.length === 0) {
                return <NoDataMessage displayName={receiverColorMapping.displayName} />;
            }
        }

        const channelX = receiverX.channel;

        if (plotType === PlotType.Histogram) {
            return renderHistogramPlot({
                channelX,
                size: wrapperDivSize,
                sharedXAxes,
                sharedYAxes,
                numBins,
                colorSet,
                showRealizationPoints,
                highlightedRealization,
            });
        }

        if (plotType === PlotType.BarChart) {
            return renderBarChart({
                channelX,
                size: wrapperDivSize,
                orientation,
                barSortBy,
                colorSet,
                highlightedRealization,
            });
        }

        if ((plotType === PlotType.Scatter || plotType === PlotType.ScatterWithColorMapping) && receiverY.channel) {
            const dataColor: ChannelReceiverChannelContent<KeyKind.REALIZATION[]> | null =
                plotType === PlotType.ScatterWithColorMapping
                    ? (receiverColorMapping.channel?.contents[0] ?? null)
                    : null;

            return renderScatterPlot({
                channelX,
                channelY: receiverY.channel,
                dataColor,
                size: wrapperDivSize,
                sharedXAxes,
                sharedYAxes,
                colorSet,
                colorScale: seqColorScale.getPlotlyColorScale(),
                highlightedRealization,
            });
        }

        return null;
    }, [
        receiverX.channel,
        receiverX.displayName,
        receiverY.channel,
        receiverY.displayName,
        receiverColorMapping.channel,
        receiverColorMapping.displayName,
        plotType,
        numBins,
        orientation,
        barSortBy,
        sharedXAxes,
        sharedYAxes,
        wrapperDivSize,
        colorSet,
        seqColorScale,
        showRealizationPoints,
        highlightedRealization,
    ]);

    // "overflow-hidden" in order to avoid flickering when zooming in browser (chrome)
    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            {content}
        </div>
    );
};

View.displayName = "View";

function calcGridDimensions(numContents: number): { numRows: number; numCols: number } {
    const numCols = Math.floor(Math.sqrt(numContents));
    const numRows = Math.ceil(numContents / numCols);
    return { numRows, numCols };
}

function MaxNumberPlotsExceededMessage(): React.ReactElement {
    return (
        <ContentWarning>
            <Warning fontSize="large" className="mb-2xs" />
            Too many plots to display. Due to performance limitations, the number of plots is limited to {MAX_NUM_PLOTS}
            .
        </ContentWarning>
    );
}

function ChannelNotConnectedMessage({ displayName }: { displayName: string }): React.ReactElement {
    return (
        <ContentInfo>
            Connect a channel to <Tag label={displayName} />
        </ContentInfo>
    );
}

function NoDataMessage({ displayName }: { displayName: string }): React.ReactElement {
    return (
        <ContentInfo>
            No data on <Tag label={displayName} />
        </ContentInfo>
    );
}

// --- Histogram Plot ---
interface HistogramPlotOptions {
    channelX: ChannelReceiverReturnData<KeyKind.REALIZATION[]>["channel"] & {};
    size: Size2D;
    sharedXAxes: boolean;
    sharedYAxes: boolean;
    numBins: number;
    colorSet: ColorSet;
    showRealizationPoints: boolean;
    highlightedRealization: number | null;
}

function renderHistogramPlot(options: HistogramPlotOptions): React.ReactElement {
    const {
        channelX,
        size,
        sharedXAxes,
        sharedYAxes,
        numBins,
        colorSet,
        showRealizationPoints,
        highlightedRealization,
    } = options;

    const numContents = channelX.contents.length;
    if (numContents > MAX_NUM_PLOTS) {
        return <MaxNumberPlotsExceededMessage />;
    }

    const { numRows, numCols } = calcGridDimensions(numContents);
    const figure = makeSubplots({
        numRows,
        numCols,
        width: size.width,
        height: size.height,
        sharedXAxes,
        sharedYAxes,
        verticalSpacing: 100 / (size.height - 50),
        horizontalSpacing: 0.2 / numCols,
        margin: { t: 0, r: 20, b: 50, l: 90 },
    });

    channelX.contents.forEach((data, cellIndex) => {
        const rowIndex = Math.floor(cellIndex / numCols);
        const colIndex = cellIndex % numCols;
        const xValues = data.dataArray.map((el) => el.value);

        figure.addTrace(
            makeHistogramTrace({ xValues, numBins, color: colorSet.getFirstColor() }),
            rowIndex + 1,
            colIndex + 1,
        );

        if (showRealizationPoints) {
            figure.addTrace(
                makeRugTrace(
                    xValues,
                    data.dataArray.map((el) => el.key) as number[],
                    colorSet.getFirstColor(),
                    highlightedRealization,
                ),
                rowIndex + 1,
                colIndex + 1,
            );
        }

        const xAxisKey = `xaxis${cellIndex + 1}` as const;
        const yAxisKey = `yaxis${cellIndex + 1}` as const;
        const layoutPatch: Partial<Layout> = {};
        layoutPatch[xAxisKey] = {
            title: { text: makeTitleFromChannelContent(data) },
            tickangle: 0,
            tickson: "boundaries",
            ticklabeloverflow: "hide past div",
        };
        layoutPatch[yAxisKey] = { title: { text: "Percentage (%)" } };
        figure.updateLayout(layoutPatch);
    });

    return <Plot data={figure.makeData()} layout={figure.makeLayout()} />;
}

/** Ticks below the histogram, one per realization. The highlighted realization gets a larger, fully opaque tick. */
function makeRugTrace(
    xValues: number[],
    realizations: number[],
    color: string,
    highlightedRealization: number | null,
): Partial<ScatterData> {
    const isHighlighted = (i: number) => highlightedRealization !== null && realizations[i] === highlightedRealization;
    const hasHighlighted = realizations.includes(highlightedRealization ?? NaN);
    // Dimmed ticks are lightened instead of made transparent, as overlapping transparent ticks would darken
    // to look like the highlighted one
    const dimmedColor = hasHighlighted ? lightenColor(color, DIMMED_RUG_LIGHTNESS) : color;
    const getColor = (i: number) => (isHighlighted(i) || !hasHighlighted ? color : dimmedColor);
    return {
        x: xValues,
        y: xValues.map(() => -2),
        type: "scatter",
        mode: "markers",
        marker: {
            color: xValues.map((_, i) => getColor(i)),
            symbol: "line-ns-open",
            line: {
                width: xValues.map((_, i) => (isHighlighted(i) ? 3 : 1)),
                color: xValues.map((_, i) => getColor(i)),
            },
            size: xValues.map((_, i) => (isHighlighted(i) ? 14 : 10)),
            opacity: hasHighlighted ? 1 : 0.6,
        },
        showlegend: false,
        name: "Realizations",
        customdata: realizations,
        hovertemplate: "Value: %{x}<br>Realization: %{customdata}<extra></extra>",
    };
}

// --- Bar Chart ---
interface BarChartOptions {
    channelX: ChannelReceiverReturnData<KeyKind.REALIZATION[]>["channel"] & {};
    size: Size2D;
    orientation: "v" | "h";
    barSortBy: BarSortBy;
    colorSet: ColorSet;
    highlightedRealization: number | null;
}

function renderBarChart(options: BarChartOptions): React.ReactElement {
    const { channelX, size, orientation, barSortBy, colorSet, highlightedRealization } = options;

    const numContents = channelX.contents.length;
    if (numContents > MAX_NUM_PLOTS) {
        return <MaxNumberPlotsExceededMessage />;
    }

    const { numRows, numCols } = calcGridDimensions(numContents);
    const figure = makeSubplots({
        numRows,
        numCols,
        width: size.width,
        height: size.height,
        sharedXAxes: false,
        sharedYAxes: false,
        verticalSpacing: 100 / (size.height - 50),
        horizontalSpacing: 0.2 / numCols,
        margin: { t: 0, r: 20, b: 50, l: 90 },
    });

    const kindOfKeyTitle = `${channelX.kindOfKey}`;

    channelX.contents.forEach((data, cellIndex) => {
        const rowIndex = Math.floor(cellIndex / numCols);
        const colIndex = cellIndex % numCols;
        const keyData = data.dataArray.map((el) => el.key);
        const valueData = data.dataArray.map((el) => el.value);
        const dataTitle = makeTitleFromChannelContent(data);

        const isHorizontal = orientation === "h";
        const sortByValue = barSortBy === BarSortBy.Value;
        const hasHighlightedBar = highlightedRealization !== null && keyData.includes(highlightedRealization);
        const isHighlightedBar = (key: unknown) => hasHighlightedBar && key === highlightedRealization;

        const trace: Partial<BarData> = {
            x: isHorizontal ? valueData : keyData,
            y: isHorizontal ? keyData : valueData,
            marker: {
                color: colorSet.getFirstColor(),
                opacity: keyData.map((key) => (hasHighlightedBar && !isHighlightedBar(key) ? DIMMED_OPACITY : 1)),
            },
            showlegend: false,
            type: "bar",
            orientation,
            hovertemplate: data.dataArray.map(
                (el) =>
                    `${kindOfKeyTitle}: <b>${el.key}</b><br>${dataTitle}: <b>${formatNumber(Number(el.value))}</b><extra></extra>`,
            ),
            hoverlabel: { bgcolor: "white", font: { size: 12, color: "black" } },
        };

        figure.addTrace(trace, rowIndex + 1, colIndex + 1);

        const xSortDescending = !isHorizontal && sortByValue;
        const ySortDescending = isHorizontal && sortByValue;

        const xAxisKey = `xaxis${cellIndex + 1}` as const;
        const yAxisKey = `yaxis${cellIndex + 1}` as const;
        const layoutPatch: Partial<Layout> = {};
        layoutPatch[xAxisKey] = {
            title: { text: isHorizontal ? dataTitle : `${kindOfKeyTitle} (hover to see values)` },
            type: xSortDescending ? "category" : "linear",
            categoryorder: xSortDescending ? "total descending" : "trace",
            showticklabels: !xSortDescending,
        };
        layoutPatch[yAxisKey] = {
            title: { text: isHorizontal ? `${kindOfKeyTitle} (hover to see values)` : dataTitle },
            type: ySortDescending ? "category" : "linear",
            categoryorder: ySortDescending ? "total descending" : "trace",
            showticklabels: !ySortDescending,
        };
        figure.updateLayout(layoutPatch);
    });

    return <Plot data={figure.makeData()} layout={figure.makeLayout()} />;
}

// --- Scatter Plot ---
interface ScatterPlotOptions {
    channelX: ChannelReceiverReturnData<KeyKind.REALIZATION[]>["channel"] & {};
    channelY: ChannelReceiverReturnData<KeyKind.REALIZATION[]>["channel"] & {};
    dataColor: ChannelReceiverChannelContent<KeyKind.REALIZATION[]> | null;
    size: Size2D;
    sharedXAxes: boolean;
    sharedYAxes: boolean;
    colorSet: ColorSet;
    colorScale: [number, string][];
    highlightedRealization: number | null;
}

function renderScatterPlot(options: ScatterPlotOptions): React.ReactElement {
    const {
        channelX,
        channelY,
        dataColor,
        size,
        sharedXAxes,
        sharedYAxes,
        colorSet,
        colorScale,
        highlightedRealization,
    } = options;

    const numPlots = channelX.contents.length * channelY.contents.length;
    if (numPlots > MAX_NUM_PLOTS) {
        return <MaxNumberPlotsExceededMessage />;
    }

    // When there's only 1 X value, stack Y values vertically to share X axis
    const singleXValue = channelX.contents.length === 1;
    const singleYValue = channelY.contents.length === 1;
    const numRows = singleXValue ? channelY.contents.length : channelX.contents.length;
    const numCols = singleXValue ? channelX.contents.length : channelY.contents.length;

    const figure = makeSubplots({
        numRows,
        numCols,
        width: size.width,
        height: size.height,
        sharedXAxes,
        sharedYAxes,
        verticalSpacing: 20 / (size.height - 80),
        horizontalSpacing: 20 / (size.width - 80),
        margin: { t: 0, r: 0, b: 80, l: 80 },
    });

    const font = {
        size: calcTextSize({
            width: size.width,
            height: size.height,
            numPlotsX: numCols,
            numPlotsY: numRows,
        }),
    };

    let cellIndex = 0;

    channelX.contents.forEach((contentX, xIndex) => {
        channelY.contents.forEach((contentY, yIndex) => {
            cellIndex++;
            const rowIndex = singleXValue ? yIndex : xIndex;
            const colIndex = singleXValue ? xIndex : yIndex;

            const traceData = buildScatterTraceData(contentX, contentY, dataColor, highlightedRealization);
            const markerColor = getMarkerColor(contentX, contentY, colorSet);
            const markerFillColor = `${markerColor}80`;
            const markerLineColor = `${markerColor}FF`;
            const hasHighlightedMarker =
                highlightedRealization !== null &&
                traceData.realizations.length > 0 &&
                traceData.realizations[traceData.realizations.length - 1] === highlightedRealization;
            const isHighlightedMarker = (i: number) => hasHighlightedMarker && i === traceData.realizations.length - 1;

            const trace: Partial<ScatterData> = {
                x: traceData.xValues,
                y: traceData.yValues,
                mode: "markers",
                marker: {
                    symbol: "circle",
                    size: traceData.realizations.map((_, i) =>
                        isHighlightedMarker(i)
                            ? dataColor
                                ? HIGHLIGHTED_COLOR_MAPPED_SCATTER_MARKER_SIZE
                                : HIGHLIGHTED_SCATTER_MARKER_SIZE
                            : SCATTER_MARKER_SIZE,
                    ),
                    // The fill is semi-transparent, except for the highlighted marker
                    color: dataColor
                        ? traceData.colorValues
                        : traceData.realizations.map((_, i) =>
                              isHighlightedMarker(i) ? markerLineColor : markerFillColor,
                          ),
                    // Without color mapping the other markers are dimmed, with it the highlighted one stands out by size and border
                    opacity: traceData.realizations.map((_, i) =>
                        hasHighlightedMarker && !dataColor && !isHighlightedMarker(i) ? DIMMED_OPACITY : 1,
                    ),
                    line: {
                        // Plotly's default outline of color mapped markers is #444, kept for all but the highlighted one
                        color: traceData.realizations.map((_, i) => {
                            if (isHighlightedMarker(i)) return "black";
                            return dataColor ? "#444" : markerLineColor;
                        }),
                        // Only the color mapped plot gets a thick border, as it can't be dimmed to stand out
                        width: traceData.realizations.map((_, i) => (dataColor && isHighlightedMarker(i) ? 2 : 1)),
                    },
                    colorscale: dataColor ? colorScale : undefined,
                    colorbar:
                        dataColor && cellIndex === 1
                            ? { title: { text: makeTitleFromChannelContent(dataColor), side: "right" } }
                            : undefined,
                },
                showlegend: false,
                type: "scatter",
                hovertemplate: traceData.realizations.map((real) =>
                    dataColor
                        ? makeHoverTextWithColor(contentX, contentY, dataColor, real)
                        : makeHoverText(contentX, contentY, real),
                ),
                hoverlabel: {
                    bgcolor: "white",
                    font: { size: 12, color: "black" },
                },
            };

            figure.addTrace(trace, rowIndex + 1, colIndex + 1);

            updateScatterAxisLayout(figure, cellIndex, {
                contentX,
                contentY,
                rowIndex,
                colIndex,
                numRows,
                numCols,
                singleXValue,
                singleYValue,
                sharedXAxes,
                sharedYAxes,
                font,
            });
        });
    });

    figure.updateLayout({ margin: { t: 5, r: 5 }, font, autosize: true });
    return <Plot data={figure.makeData()} layout={figure.makeLayout()} />;
}

function buildScatterTraceData(
    contentX: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>,
    contentY: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>,
    dataColor: ChannelReceiverChannelContent<KeyKind.REALIZATION[]> | null,
    highlightedRealization: number | null,
): { xValues: number[]; yValues: number[]; colorValues: number[]; realizations: number[] } {
    // Build lookup maps on realization keys
    const xMap = new Map(contentX.dataArray.map((el) => [el.key, el.value as number]));
    const yMap = new Map(contentY.dataArray.map((el) => [el.key, el.value as number]));
    const colorMap = dataColor ? new Map(dataColor.dataArray.map((el) => [el.key, el.value as number])) : null;

    // We need to find common realization keys across all used channels in order to cross-plot
    const commonKeys = [...xMap.keys()]
        .filter((key) => yMap.has(key) && (colorMap === null || colorMap.has(key)))
        .sort((a, b) => (a as number) - (b as number));

    const xValues: number[] = [];
    const yValues: number[] = [];
    const colorValues: number[] = [];
    const realizations: number[] = [];

    commonKeys.forEach((key) => {
        xValues.push(xMap.get(key)!);
        yValues.push(yMap.get(key)!);
        if (colorMap) colorValues.push(colorMap.get(key)!);
        realizations.push(key as number);
    });

    // Plotly draws points in data order, so the highlighted realization goes last to be on top
    const highlightedIndex = highlightedRealization === null ? -1 : realizations.indexOf(highlightedRealization);
    if (highlightedIndex === -1) {
        return { xValues, yValues, colorValues, realizations };
    }

    return {
        xValues: moveItemAtIndexToEnd(xValues, highlightedIndex),
        yValues: moveItemAtIndexToEnd(yValues, highlightedIndex),
        colorValues: moveItemAtIndexToEnd(colorValues, highlightedIndex),
        realizations: moveItemAtIndexToEnd(realizations, highlightedIndex),
    };
}

function getMarkerColor(
    contentX: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>,
    contentY: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>,
    colorSet: ColorSet,
): string {
    const { preferredColor: prefColorX } = contentX.metaData;
    const { preferredColor: prefColorY } = contentY.metaData;

    // Prefer X's color, then Y's, then fall back to colorSet default
    return prefColorX ?? prefColorY ?? colorSet.getFirstColor();
}

interface AxisLayoutOptions {
    contentX: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>;
    contentY: ChannelReceiverChannelContent<KeyKind.REALIZATION[]>;
    rowIndex: number;
    colIndex: number;
    numRows: number;
    numCols: number;
    singleXValue: boolean;
    singleYValue: boolean;
    sharedXAxes: boolean;
    sharedYAxes: boolean;
    font: { size: number };
}

function updateScatterAxisLayout(figure: Figure, cellIndex: number, opts: AxisLayoutOptions): void {
    const {
        contentX,
        contentY,
        rowIndex,
        colIndex,
        numRows,
        singleXValue,
        singleYValue,
        sharedXAxes,
        sharedYAxes,
        font,
    } = opts;

    const isBottomRow = rowIndex === numRows - 1;
    const isLeftColumn = colIndex === 0;

    // Show X title: always if multiple X values, otherwise only on bottom row
    const showXTitle = !singleXValue || isBottomRow;
    // Show Y title: always if multiple Y values, otherwise only on left column
    const showYTitle = !singleYValue || isLeftColumn;

    // Tick labels: hide interior ones only when axes are shared AND content is the same
    const showXTickLabels = !sharedXAxes || !singleXValue || isBottomRow;
    const showYTickLabels = !sharedYAxes || !singleYValue || isLeftColumn;

    const xAxisKey = `xaxis${cellIndex}` as const;
    const yAxisKey = `yaxis${cellIndex}` as const;
    const layoutPatch: Partial<Layout> = {};
    layoutPatch[xAxisKey] = {
        title: showXTitle ? { text: makeTitleFromChannelContent(contentX), font } : undefined,
        showticklabels: showXTickLabels,
    };
    layoutPatch[yAxisKey] = {
        title: showYTitle ? { text: makeTitleFromChannelContent(contentY), font } : undefined,
        showticklabels: showYTickLabels,
    };
    figure.updateLayout(layoutPatch);
}
