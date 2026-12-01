import type { BarData, BoxData, HistogramData, ScatterData, ViolinData } from "plotly.js";

import { HistogramType, makeHistogramBins, type HistogramBins } from "@modules/_shared/histogram";
import type { Table } from "@modules/_shared/InplaceVolumes/Table";
import { PlotType } from "@modules/InplaceVolumesNew/typesAndEnums";

import type { ColorEntry } from "./GroupedTableData";
import { makePlotlyBarTraces, type BarSortBy } from "./plotly/bar";
import { makePlotlyBoxPlotTraces } from "./plotly/box";
import { makePlotlyConvergenceTraces } from "./plotly/convergence";
import { makePlotlyDensityTraces } from "./plotly/distribution";
import { makePlotlyHistogramTraces } from "./plotly/histogram";

export type PlotTrace = Partial<BarData | BoxData | HistogramData | ScatterData | ViolinData>;

export type MakePlotDataOptions = {
    plotType: PlotType;
    firstResultName: string;
    secondResultNameOrSelectorName: string;
    histogramBins: number;
    barSortBy: BarSortBy;
    showStatisticalMarkers: boolean;
    showRealizationPoints: boolean;
    showPercentageInBar: boolean;
    showStatisticalLabels: boolean;
    /** Name the subplot in hovers, e.g. the sensitivity case when the colour is a zone. */
    showSubplotLabelInHover?: boolean;
    /** Realization to mark in the plots, if it is in the data. */
    highlightedRealization: number | null;
    /** Plotly only shares histogram bins between traces when the bars are not overlaid. */
    histogramType?: HistogramType;
};

/**
 * Creates a function that generates plot data from pre-grouped ColorEntry[].
 * This uses the color and label information already computed by GroupedTableData.
 */
export function makePlotData({
    plotType,
    firstResultName,
    secondResultNameOrSelectorName,
    histogramBins,
    barSortBy,
    showStatisticalMarkers,
    showRealizationPoints,
    showPercentageInBar,
    showStatisticalLabels,
    showSubplotLabelInHover = false,
    highlightedRealization,
    histogramType,
}: MakePlotDataOptions): (colorEntries: ColorEntry[], subplotLabel?: string) => PlotTrace[] {
    return (colorEntries: ColorEntry[], subplotLabel?: string): PlotTrace[] => {
        const data: PlotTrace[] = [];
        // Plotly bins all histogram traces of a subplot like the first one, so highlighted bars must do the same
        let sharedBins: HistogramBins | null = null;

        for (const entry of colorEntries) {
            const { colorLabel: title, color, table } = entry;
            const firstEntryTraceIndex = data.length;

            if (plotType === PlotType.HISTOGRAM) {
                if (!sharedBins && histogramType !== HistogramType.Overlay) {
                    const finiteValues = (
                        (table.getColumn(firstResultName)?.getAllRowValues() ?? []) as number[]
                    ).filter(Number.isFinite);
                    sharedBins = finiteValues.length > 0 ? makeHistogramBins(finiteValues, histogramBins) : null;
                }
                data.push(
                    ...makeHistogram(
                        title,
                        table,
                        firstResultName,
                        color,
                        histogramBins,
                        showStatisticalMarkers,
                        showRealizationPoints,
                        showPercentageInBar,
                        showStatisticalLabels,
                        highlightedRealization,
                        sharedBins,
                    ),
                );
            } else if (plotType === PlotType.CONVERGENCE) {
                data.push(...makeConvergencePlot(title, table, firstResultName, color, highlightedRealization));
            } else if (plotType === PlotType.DISTRIBUTION) {
                data.push(
                    ...makeDensityPlot(
                        title,
                        table,
                        firstResultName,
                        color,
                        showRealizationPoints,
                        showStatisticalMarkers,
                        showStatisticalLabels,
                        highlightedRealization,
                    ),
                );
            } else if (plotType === PlotType.BOX) {
                data.push(
                    ...makeBoxPlot(
                        title,
                        table,
                        firstResultName,
                        color,
                        showStatisticalMarkers,
                        showRealizationPoints,
                        highlightedRealization,
                    ),
                );
            } else if (plotType === PlotType.BAR) {
                data.push(
                    ...makeBarPlot(
                        title,
                        table,
                        firstResultName,
                        secondResultNameOrSelectorName,
                        color,
                        barSortBy,
                        showStatisticalMarkers,
                        highlightedRealization,
                    ),
                );
            }

            for (const trace of data.slice(firstEntryTraceIndex)) {
                trace.legendgroup = entry.colorKey;
                if (showSubplotLabelInHover && subplotLabel) {
                    prependHoverLine(trace, subplotLabel);
                }
            }
        }

        return data;
    };
}

/**
 * Box statistics and density curves hover from the trace name instead, which is also the legend name.
 */
function prependHoverLine(trace: PlotTrace, line: string): void {
    const prepend = (text: string) => `${line}<br>${text}`;
    if (typeof trace.hovertemplate === "string") {
        trace.hovertemplate = prepend(trace.hovertemplate);
    } else if (Array.isArray(trace.hovertemplate)) {
        trace.hovertemplate = trace.hovertemplate.map(prepend);
    }
    if (trace.type === "box" && Array.isArray(trace.text)) {
        trace.text = trace.text.map((text) => prepend(String(text)));
    }
}

/**
 * Keeps a single legend entry per legendgroup: the first trace, across all subplots, that wants one.
 */
export function hideRepeatedLegendEntries(traces: PlotTrace[]): void {
    const groupsWithLegendEntry = new Set<string | undefined>();
    for (const trace of traces) {
        if (trace.showlegend === false) {
            continue;
        }
        if (groupsWithLegendEntry.has(trace.legendgroup)) {
            trace.showlegend = false;
        } else {
            groupsWithLegendEntry.add(trace.legendgroup);
        }
    }
}

function makeBarPlot(
    title: string,
    table: Table,
    resultName: string,
    selectorName: string,
    color: string,
    barSortBy: BarSortBy,
    showStatisticalMarkers: boolean,
    highlightedRealization: number | null,
): PlotTrace[] {
    const resultColumn = table.getColumn(resultName);

    if (!resultColumn) {
        return [];
    }
    const selectorColumn = table.getColumn(selectorName);
    if (!selectorColumn) {
        return [];
    }

    return makePlotlyBarTraces({
        title,
        yValues: resultColumn.getAllRowValues() as number[],
        xValues: selectorColumn.getAllRowValues(),
        resultName,
        selectorName,
        color,
        barSortBy,
        showStatisticalMarkers,
        highlightedRealization,
    });
}

function makeConvergencePlot(
    title: string,
    table: Table,
    resultName: string,
    color: string,
    highlightedRealization: number | null,
): PlotTrace[] {
    const realColumn = table.getColumn("REAL");
    const resultColumn = table.getColumn(resultName);
    if (!realColumn) {
        throw new Error("REAL column not found");
    }
    if (!resultColumn) {
        return [];
    }

    const realValues = realColumn.getAllRowValues() as number[];
    const resultValues = resultColumn.getAllRowValues() as number[];
    return makePlotlyConvergenceTraces({ title, realValues, resultValues, color, highlightedRealization });
}

function makeHistogram(
    title: string,
    table: Table,
    resultName: string,
    color: string,
    numBins: number,
    showStatisticalMarkers: boolean,
    showRealizationPoints: boolean,
    showPercentageInBar: boolean,
    showStatisticalLabels: boolean,
    highlightedRealization: number | null,
    sharedBins: HistogramBins | null,
): PlotTrace[] {
    const resultColumn = table.getColumn(resultName);
    if (!resultColumn) {
        return [];
    }

    return makePlotlyHistogramTraces({
        sharedBins,
        title,
        values: resultColumn.getAllRowValues() as number[],
        realizations: getRealizations(table),
        resultName,
        color,
        numBins,
        showStatisticalMarkers,
        showRealizationPoints,
        showStatisticalLabels,
        showPercentageInBar,
        highlightedRealization,
    });
}

function makeDensityPlot(
    title: string,
    table: Table,
    resultName: string,
    color: string,
    showRealizationPoints: boolean,
    showStatisticalMarkers: boolean,
    showStatisticalLabels: boolean,
    highlightedRealization: number | null,
): PlotTrace[] {
    const resultColumn = table.getColumn(resultName);
    if (!resultColumn) {
        return [];
    }

    const xValues = resultColumn.getAllRowValues().map((el) => parseFloat(el.toString()));

    return makePlotlyDensityTraces({
        title,
        values: xValues,
        realizations: getRealizations(table),
        color,
        resultName,
        showRealizationPoints,
        showStatisticalMarkers,
        showStatisticalLabels,
        highlightedRealization,
    });
}

function makeBoxPlot(
    title: string,
    table: Table,
    resultName: string,
    color: string,
    showStatisticalMarkers: boolean,
    showRealizationPoints: boolean,
    highlightedRealization: number | null,
): PlotTrace[] {
    const resultColumn = table.getColumn(resultName);
    if (!resultColumn) {
        return [];
    }
    return makePlotlyBoxPlotTraces({
        title,
        values: resultColumn.getAllRowValues() as number[],
        realizations: getRealizations(table),
        resultName,
        color,
        showStatisticalMarkers,
        showRealizationPoints,
        highlightedRealization,
    });
}

function getRealizations(table: Table): number[] {
    const realColumn = table.getColumn("REAL");
    if (!realColumn) {
        throw new Error("REAL column not found");
    }
    return realColumn.getAllRowValues() as number[];
}
