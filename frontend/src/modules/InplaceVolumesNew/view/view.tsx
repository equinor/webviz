import React from "react";

import { useAtomValue } from "jotai";
import { orderBy } from "lodash";

import { HoverTopic, useHoverValue } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useColorSet } from "@framework/WorkbenchSettings";
import { Table } from "@lib/components/Table";
import { TableCompositions } from "@lib/components/Table/compositions";
import type { TableSortState } from "@lib/components/Table/typesAndEnums";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE } from "@modules/_shared/InplaceVolumes/sensitivityUtils";

import type { Interfaces } from "../interfaces";

import {
    areTableDefinitionSelectionsValidAtom,
    areTableNamesAvailableAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
} from "./atoms/baseAtoms";
import { areSelectedTablesComparableAtom } from "./atoms/derivedAtoms";
import { aggregatedTableDataQueriesAtom } from "./atoms/queryAtoms";
import { useMakeViewStatusWriterMessages } from "./hooks/useMakeViewStatusWriterMessages";
import { useBuildPlotAndTable } from "./hooks/usePlotAndTableBuilder";
import { usePublishToDataChannels } from "./hooks/usePublishToDataChannels";
import { makeStatisticsTableColumns } from "./utils/makeStatisticsTableColumns";
import type { StatisticsTableRowData } from "./utils/TableBuilder";

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const colorSet = useColorSet(props.workbenchSettings);

    const moduleInstanceId = props.viewContext.getInstanceIdString();
    const hoveredRegion = useHoverValue(HoverTopic.REGION, props.hoverService, moduleInstanceId);
    const hoveredZone = useHoverValue(HoverTopic.ZONE, props.hoverService, moduleInstanceId);
    const hoveredFacies = useHoverValue(HoverTopic.FACIES, props.hoverService, moduleInstanceId);

    const plotDivRef = React.useRef<HTMLDivElement>(null);
    const plotDivBoundingRect = useElementBoundingRect(plotDivRef);

    const aggregatedTableDataQueries = useAtomValue(aggregatedTableDataQueriesAtom);
    const areSelectedTablesComparable = useAtomValue(areSelectedTablesComparableAtom);
    const areTableDefinitionSelectionsValid = useAtomValue(areTableDefinitionSelectionsValidAtom);
    const areTableNamesAvailable = useAtomValue(areTableNamesAvailableAtom);
    const isSensitivityEnsembleSelectionBlocked = useAtomValue(isSensitivityEnsembleSelectionBlockedAtom);
    const showStatisticsTable = props.viewContext.useSettingsToViewInterfaceValue("showTable");
    const filter = props.viewContext.useSettingsToViewInterfaceValue("filter");
    const resultName = props.viewContext.useSettingsToViewInterfaceValue("resultName");
    const subplotBy = props.viewContext.useSettingsToViewInterfaceValue("subplotBy");
    const colorBy = props.viewContext.useSettingsToViewInterfaceValue("colorBy");

    const [tableSortState, setTableSortState] = React.useState<TableSortState[]>([]);

    useMakeViewStatusWriterMessages(props.viewContext, ensembleSet, resultName, subplotBy, colorBy);

    const plotAndTableData = useBuildPlotAndTable(
        props.viewContext,
        ensembleSet,
        colorSet,
        plotDivBoundingRect.width,
        plotDivBoundingRect.height,
        hoveredRegion,
        hoveredZone,
        hoveredFacies,
    );

    const table = plotAndTableData?.table;
    const plots = plotAndTableData?.plots;
    const statisticsTableData = plotAndTableData?.statisticsTableData;

    usePublishToDataChannels(props.viewContext, ensembleSet, colorSet, table);

    const tableColumns = React.useMemo(() => {
        if (!statisticsTableData) return null;
        return makeStatisticsTableColumns(
            statisticsTableData.subplotByLabel,
            statisticsTableData.colorByLabel,
            statisticsTableData.barCategoryLabel,
        );
    }, [statisticsTableData]);

    const collatedTableRows = React.useMemo(() => {
        if (!statisticsTableData?.rows) return [];

        return orderBy(
            statisticsTableData.rows,
            tableSortState.map((s) => s.columnKey),
            tableSortState.map((s) => s.direction as "asc" | "desc"),
        );
    }, [statisticsTableData, tableSortState]);

    // Ordered from lowest to highest priority within each kind, as a later message overrides an earlier one.
    // An error message takes precedence over an info message in the wrapper.
    function makeStatusMessage(): { infoMessage?: string; warningMessage?: string; errorMessage?: string } | null {
        let infoMessage: string | undefined;
        let warningMessage: string | undefined;
        let errorMessage: string | undefined;

        if (!areTableDefinitionSelectionsValid) {
            infoMessage = "Invalid selection - see the settings.";
        }

        if (filter.ensembleIdents.length > 0 && !areTableNamesAvailable) {
            warningMessage = `No inplace volumes tables available for the selected ensemble${filter.ensembleIdents.length > 1 ? "s" : ""}.`;
        }

        if (!areSelectedTablesComparable) {
            errorMessage =
                "Selected inplace volumes tables are not comparable due to mismatching fluids, result names or index columns";
        }
        if (aggregatedTableDataQueries.allQueriesFailed) {
            errorMessage = "Failed to load inplace volumes table data";
        }
        if (isSensitivityEnsembleSelectionBlocked) {
            errorMessage = SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE;
        }

        return infoMessage || warningMessage || errorMessage ? { infoMessage, warningMessage, errorMessage } : null;
    }

    const statusMessage = makeStatusMessage();

    return (
        <div className="flex h-full min-h-0 flex-col">
            <ContentMessageWrapper
                blocking={aggregatedTableDataQueries.isFetching}
                infoMessage={statusMessage?.infoMessage}
                warningMessage={statusMessage?.warningMessage}
                errorMessage={statusMessage?.errorMessage}
            >
                <div ref={plotDivRef} className="flex-1 overflow-hidden">
                    {plots}
                </div>
                {!statusMessage && showStatisticsTable && statisticsTableData && tableColumns && (
                    <div className="px-sm py-xs max-h-1/4 min-h-0 flex-none overflow-auto">
                        <Table.Root
                            fixed
                            compact
                            size="small"
                            height="100%"
                            sortable="multiple"
                            columnSorting={tableSortState}
                            onChangeColumnSort={setTableSortState}
                        >
                            <Table.Head sticky>
                                {tableColumns.map((col) => (
                                    <Table.Column
                                        key={col.columnId}
                                        colKey={col.columnId}
                                        widthInPercent={col.sizeInPercent}
                                    >
                                        {col.label}
                                    </Table.Column>
                                ))}
                            </Table.Head>
                            <Table.Body>
                                <TableCompositions.VirtualizedRows rows={collatedTableRows}>
                                    {(row) => (
                                        <Table.Row key={row.id}>
                                            {tableColumns.map((col) => (
                                                <TableCell
                                                    key={col.columnId}
                                                    row={row}
                                                    value={row[col.columnId]}
                                                    columnId={col.columnId}
                                                    colorMap={statisticsTableData.colorMap}
                                                />
                                            ))}
                                        </Table.Row>
                                    )}
                                </TableCompositions.VirtualizedRows>
                            </Table.Body>
                        </Table.Root>
                    </div>
                )}
            </ContentMessageWrapper>
        </div>
    );
}

function TableCell<TK extends keyof StatisticsTableRowData>(props: {
    value: StatisticsTableRowData[TK];
    columnId: TK;
    row: StatisticsTableRowData;
    colorMap: Map<string, string>;
}) {
    if (props.columnId === "colorByValue") {
        const rowColor = props.colorMap.get(props.row.colorByKey);
        return (
            <Table.Cell>
                <div className="gap-xs flex items-center">
                    <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: rowColor }} />
                    <span>{props.value}</span>
                </div>
            </Table.Cell>
        );
    }

    return <Table.Cell>{props.value}</Table.Cell>;
}
