import React from "react";

import { resolveWrapperProps, type ComponentWrapperProps } from "@lib/components/_shared/utils/wrapperProps";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { TableCellColumnContext } from "../_contexts/tableCellColumnContext";
import { useTableColumnContext } from "../_contexts/tableColumnContext";
import { TableRootContext, useTableRootContext } from "../_contexts/tableRootContext";
import { useTableRowFocusContext } from "../_contexts/tableRowFocusContext";
import { useTableSectionContext } from "../_contexts/tableSectionContext";

import type { ColumnMetaData } from "./column";
import type { TableRootProps } from "./root";

export type TableRowProps = {
    /** When true, makes this row selectable, overriding the table-level `selectable` setting. */
    selectable?: boolean;
    /** Overrides the sortable behavior for columns within this row. */
    sortable?: TableRootProps["sortable"];
    /** Unique key identifying this row, required for row selection to work. */
    rowKey?: string;
    /**
     * Cells inherit column-level props (e.g. `stickyLeftPx`) from the leaf column at the same position. Set to
     * false for rows whose cells span several columns, such as the generated header rows. @default true
     */
    inheritColumnProps?: boolean;
    /** The table cells to render. */
    children?: React.ReactNode;

    /** Internal: Specifies what columns to use for each cell in the set. Defaults to the leaf columns */
    _columns?: ColumnMetaData[];
} & ComponentWrapperProps<React.TableHTMLAttributes<HTMLTableRowElement>>;

export const Row = React.forwardRef<HTMLTableRowElement, TableRowProps>(function Row(props, ref): React.ReactNode {
    const baseProps = resolveWrapperProps(props, "rowKey", "sortable", "selectable", "inheritColumnProps");

    const rootContext = useTableRootContext();
    const sectionContext = useTableSectionContext();
    const columnContext = useTableColumnContext();
    const rowSelectContext = useTableRowFocusContext();

    const isSelectable = (props.selectable ?? rootContext.selectable) && sectionContext === "body";
    const isSelected = !!props.rowKey && isSelectable && rootContext.rowSelection.includes(props.rowKey);

    const childrenWithContext = provideLeafColumns(props.children, props._columns ?? columnContext.leafColumns);

    // TODO: Nicely allow text selection AND click select. See old table

    if (isSelectable && props.rowKey === undefined) {
        console.warn("`rowKey` prop is required for keyboard navigation of selectable rows");
    }

    const hasFocus = Boolean(rowSelectContext && rowSelectContext.currentFocus === props.rowKey);
    const focusVisible = hasFocus && rowSelectContext?.focusVisible;

    return (
        <tr
            {...baseProps}
            ref={ref}
            data-selected={isSelected ? "" : undefined}
            className={resolveClassNames(baseProps.className, {
                // Pinned cells mirror the row's hover/selection background through this group
                "group/row": isSelectable,
                "font-normal": sectionContext === "body",
                "font-extrabold": sectionContext !== "body",
                "text-neutral-subtle": true,
                "hover:bg-neutral-hover": isSelectable && !isSelected,
                // Follows the EDS Table pattern: selected rows get a muted fill and keep the regular text color
                "bg-accent hover:bg-accent-hover": isSelected,
                "outline-focus outline-2 -outline-offset-2": focusVisible,
            })}
            onClick={(evt) => {
                if (!isSelectable) return;
                if (!props.rowKey) return console.warn("Missing row identifier key");

                rowSelectContext?.focusRow(props.rowKey);
                rootContext.onRowSelect(props.rowKey);
                props?.onClick?.(evt);
            }}
        >
            <TableRootContext.Provider value={{ ...rootContext, sortable: props.sortable ?? rootContext.sortable }}>
                {childrenWithContext}
            </TableRootContext.Provider>
        </tr>
    );
});

/**
 * Gives each cell child the leaf column at its position, so `Cell` can inherit column-level props (e.g. sticky
 * offsets) without the consumer repeating them. Passed via context so wrapper components around `Cell` still work.
 */
function provideLeafColumns(children: React.ReactNode, leafColumns: ColumnMetaData[]): React.ReactNode {
    if (leafColumns.length === 0) return children;

    let cellIndex = 0;
    // eslint-disable-next-line @eslint-react/no-children-map -- Cells are matched to leaf columns by position
    return React.Children.map(children, (child) => {
        // Empty nodes render nothing, so they do not occupy a column
        if (child === null || child === undefined || typeof child === "boolean") return child;

        // A cell spanning several columns belongs to none of them, so it inherits nothing
        const leafColumn = leafColumns[cellIndex] ?? null;

        cellIndex += 1;

        return <TableCellColumnContext.Provider value={leafColumn}>{child}</TableCellColumnContext.Provider>;
    });
}
