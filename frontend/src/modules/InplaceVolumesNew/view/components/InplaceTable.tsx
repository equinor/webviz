import React from "react";

import { orderBy } from "lodash";

import { Table } from "@lib/components/Table";
import { TableCompositions } from "@lib/components/Table/compositions";
import type { TableSortState } from "@lib/components/Table/typesAndEnums";

import { makeStatisticsTableColumns } from "../utils/makeStatisticsTableColumns";
import type { StatisticsTableData, StatisticsTableRowData } from "../utils/TableBuilder";

export type InplaceTableProps = {
    statisticsTableData: StatisticsTableData;
};

export function InplaceTable(props: InplaceTableProps): React.ReactNode {
    const { statisticsTableData } = props;
    const [tableSortState, setTableSortState] = React.useState<TableSortState[]>([]);

    const tableColumns = React.useMemo(
        () =>
            makeStatisticsTableColumns(
                statisticsTableData.subplotByLabel,
                statisticsTableData.colorByLabel,
                statisticsTableData.barCategoryLabel,
            ),
        [statisticsTableData],
    );

    const collatedTableRows = React.useMemo(
        () =>
            orderBy(
                statisticsTableData.rows,
                tableSortState.map((s) => s.columnKey),
                tableSortState.map((s) => s.direction as "asc" | "desc"),
            ),
        [statisticsTableData, tableSortState],
    );

    return (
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
                        <Table.Column key={col.columnId} colKey={col.columnId} widthInPercent={col.sizeInPercent}>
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
