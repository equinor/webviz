import { useAtomValue } from "jotai";

import type { EnsembleSet } from "@framework/EnsembleSet";
import type { ViewContext } from "@framework/ModuleContext";
import type { ColorSet } from "@lib/utils/ColorSet";
import { createSensitivityCaseColorMap, REAL_COLUMN_NAME } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import type { Table } from "@modules/_shared/InplaceVolumes/Table";
import { makeTableFromApiData } from "@modules/_shared/InplaceVolumes/tableUtils";
import { TableOriginKey } from "@modules/_shared/InplaceVolumes/types";
import type { Interfaces } from "@modules/InplaceVolumesNew/interfaces";
import { PlotType, type InplaceVolumesPlotOptions } from "@modules/InplaceVolumesNew/typesAndEnums";

import { colorByAtom, resultNameAtom, plotTypeAtom, selectorColumnAtom, subplotByAtom } from "../atoms/baseAtoms";
import { dashboardSettingRealizationAtom } from "../atoms/dashboardSettingAtoms";
import { selectedEnsembleSensitivitiesAtom, sensitivityCaseLabelOrderAtom } from "../atoms/derivedAtoms";
import { aggregatedTableDataQueriesAtom } from "../atoms/queryAtoms";
import { makeInplaceVolumesPlotTitle } from "../utils/createTitle";
import { GroupedTableData } from "../utils/GroupedTableData";
import { PlotBuilder } from "../utils/PlotBuilder";
import { makePlotData, type MakePlotDataOptions } from "../utils/plotComponentUtils";
import { configurePlotlyLayoutAxisByPlotType } from "../utils/plotlyLayoutAxisOptions";
import { buildStatisticsTableData, type StatisticsTableData } from "../utils/TableBuilder";

export function useBuildPlotAndTable(
    viewContext: ViewContext<Interfaces>,
    ensembleSet: EnsembleSet,
    colorSet: ColorSet,
    hoveredRegion: string | null,
    hoveredZone: string | null,
    hoveredFacies: string | null,
): {
    makePlots: (width: number, height: number) => React.ReactNode;
    table: Table;
    statisticsTableData: StatisticsTableData;
} | null {
    const aggregatedTableDataQueries = useAtomValue(aggregatedTableDataQueriesAtom);
    const plotType = useAtomValue(plotTypeAtom);
    const resultName = useAtomValue(resultNameAtom);
    const selectorColumn = useAtomValue(selectorColumnAtom);
    const subplotBy = useAtomValue(subplotByAtom);
    const colorBy = useAtomValue(colorByAtom);
    const dashboardRealization = useAtomValue(dashboardSettingRealizationAtom);
    const sensitivities = useAtomValue(selectedEnsembleSensitivitiesAtom);
    const sensitivityCaseLabelOrder = useAtomValue(sensitivityCaseLabelOrderAtom);
    const filter = viewContext.useSettingsToViewInterfaceValue("filter");
    const {
        histogramType,
        histogramBins,
        barSortBy,
        showStatisticalMarkers,
        showRealizationPoints,
        sharedXAxis,
        sharedYAxis,
        hideConstants,
        showPercentageInHistogram,
        showStatisticalLabels,
    }: InplaceVolumesPlotOptions = { ...viewContext.useSettingsToViewInterfaceValue("plotOptions") };

    // Return null if there is no data to plot
    if (aggregatedTableDataQueries.tablesData.length === 0 || !resultName) {
        return null;
    }

    // Handle cases where there is a second response
    let barSelectorColumn: string | null = null;
    if (plotType === PlotType.BAR && selectorColumn) {
        barSelectorColumn = selectorColumn.toString();
    }

    const table = makeTableFromApiData(aggregatedTableDataQueries.tablesData);

    // Guard against grouping by a column that is not present in the aggregated table.
    // This happens when a selector (e.g. FACIES) is only available in some of the selected
    // tables: the backend is then not asked to group by it, so the column is absent from the
    // returned data and splitting by it (in GroupedTableData) would throw "Column not found".
    if (!table.getColumn(subplotBy) || !table.getColumn(colorBy)) {
        return null;
    }

    const title = makeInplaceVolumesPlotTitle(resultName, subplotBy);
    viewContext.setInstanceTitle(title);

    // The dashboard realization only highlights while at least one shown ensemble has it. Traces of an
    // ensemble without it are then dimmed along with the others; with none having it, nothing is dimmed.
    const highlightedRealization =
        dashboardRealization !== null &&
        table.getColumn(REAL_COLUMN_NAME)?.getUniqueValues().includes(dashboardRealization)
            ? dashboardRealization
            : null;

    // Create GroupedTableData - shared data structure for plot and table
    const categoryOrder = new Map<string, readonly string[]>(
        filter.indicesWithValues.map((index) => [index.indexColumn, index.values]),
    );
    if (sensitivityCaseLabelOrder) {
        categoryOrder.set(TableOriginKey.SENSITIVITY, sensitivityCaseLabelOrder);
    }
    const colorOverrides =
        sensitivities && colorBy === TableOriginKey.SENSITIVITY
            ? createSensitivityCaseColorMap(sensitivities, colorSet)
            : undefined;
    const groupedData = new GroupedTableData({
        table,
        subplotBy,
        colorBy,
        ensembleSet,
        colorSet,
        categoryOrder,
        colorOverrides,
    });

    // Filter out grouped entries where all values are constant (zero variance)
    if (hideConstants) {
        groupedData.filterConstantEntries(resultName);
    }

    const plotDataOptions: MakePlotDataOptions = {
        plotType,
        firstResultName: resultName ?? "",
        secondResultNameOrSelectorName: barSelectorColumn ?? "",
        histogramBins,
        barSortBy,
        showStatisticalMarkers,
        showRealizationPoints,
        showPercentageInBar: showPercentageInHistogram,
        showStatisticalLabels,
        showSubplotLabelInHover: subplotBy !== colorBy,
        highlightedRealization,
    };

    const plotBuilder = new PlotBuilder(groupedData, makePlotData(plotDataOptions));

    // Configure plot-type-specific axis options
    const barSelectorLength = barSelectorColumn
        ? (table.getColumn(barSelectorColumn)?.getUniqueValues().length ?? 0)
        : 0;
    configurePlotlyLayoutAxisByPlotType(plotBuilder, {
        plotType,
        resultName,
        barSelectorColumn,
        subplotBy,
        colorBy,
        histogramType,
        barSelectorLength,
        // With subplot = colour, each subplot holds a single row.
        boxRowLabels: subplotBy === colorBy ? null : groupedData.getColorLabels(),
        numSubplots: groupedData.getNumSubplots(),
    });

    // A zoom on one plot type or response is meaningless on another, and can leave the plot empty.
    plotBuilder.setUiRevision([plotType, resultName, barSelectorColumn, subplotBy, colorBy, histogramType].join("|"));

    // Set highlighted subplots based on hover state
    const hoveredItem = hoveredRegion ?? hoveredZone ?? hoveredFacies;
    if (hoveredItem) {
        plotBuilder.setHighlightedSubPlots([hoveredItem]);
    }

    function makePlots(width: number, height: number): React.ReactNode {
        return plotBuilder.build(height, width, {
            horizontalSpacing: 80 / width,
            showGrid: true,
            sharedXAxes: sharedXAxis ? "all" : false,
            sharedYAxes: sharedYAxis ? "all" : false,
            margin: { t: 20, b: 10, l: 50, r: 20 },
        });
    }

    // Per-category bars are category means, so the statistics follow the same split. Per-REAL bars are
    // the samples themselves and stay pooled.
    const statisticsBarCategory =
        barSelectorColumn &&
        barSelectorColumn !== REAL_COLUMN_NAME &&
        barSelectorColumn !== subplotBy &&
        barSelectorColumn !== colorBy &&
        table.getColumn(barSelectorColumn)
            ? { column: barSelectorColumn, order: categoryOrder.get(barSelectorColumn) }
            : null;
    const statisticsTableData = buildStatisticsTableData(groupedData, resultName, statisticsBarCategory);

    return { makePlots, table, statisticsTableData };
}
