import React from "react";

import { resolveWrapperProps, type ComponentWrapperProps } from "@lib/components/_shared/utils/wrapperProps";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { TableCellColumnContext } from "../_contexts/tableCellColumnContext";
import { useTableColumnContext } from "../_contexts/tableColumnContext";
import { TableRootContext, useTableRootContext } from "../_contexts/tableRootContext";
import { useTableRowFocusContext } from "../_contexts/tableRowFocusContext";
import { useTableSectionContext } from "../_contexts/tableSectionContext";
import { useTableSelectionContext } from "../_contexts/tableSelectionContext";

import { Cell } from "./cell";
import type { ColumnMetaData } from "./column";
import type { TableRootProps } from "./root";
import { TableCheckbox } from "./tableCheckbox";

export type TableRowProps = {
    /** When true, makes this row selectable, overriding the table-level `selectable` setting. */
    selectable?: boolean;
    /** Overrides the sortable behavior for columns within this row. */
    sortable?: TableRootProps["sortable"];
    /** Unique key identifying this row, required for row selection to work. */
    rowKey?: unknown;
    /**
     * Cells inherit column-level props (e.g. `stickyLeftPx`) from the leaf column at the same position. Set to
     * false for rows whose cells span several columns, such as the generated header rows. @default true
     */
    inheritColumnProps?: boolean;
    /** The table cells to render. */
    children?: React.ReactNode;

    hideCheckboxCell?: boolean;

    /** Internal: Specifies what columns to use for each cell in the set. Defaults to the leaf columns */
    _columns?: ColumnMetaData[];
} & ComponentWrapperProps<React.TableHTMLAttributes<HTMLTableRowElement>>;

export const Row = React.forwardRef<HTMLTableRowElement, TableRowProps>(function Row(props, ref): React.ReactNode {
    const baseProps = resolveWrapperProps(
        props,
        "rowKey",
        "sortable",
        "selectable",
        "inheritColumnProps",
        "hideCheckboxCell",
        "_columns",
    );

    const rootContext = useTableRootContext();
    const sectionContext = useTableSectionContext();
    const columnContext = useTableColumnContext();
    const rowSelectContext = useTableRowFocusContext();

    const { selectedKeys, toggleSelection, isSelectable, isMultiSelect } = useTableSelectionContext();

    const selectable = props.selectable ?? isSelectable;
    const rowIsSelectable = selectable && sectionContext === "body";
    const isSelected = props.rowKey != null && rowIsSelectable && selectedKeys.includes(props.rowKey);

    const extraCols = [];

    if (!props.hideCheckboxCell && sectionContext === "body" && isMultiSelect) {
        extraCols.push(
            <Cell key={"--checkbox"}>
                <TableCheckbox rowKey={props.rowKey} disabled={!rowIsSelectable} />
            </Cell>,
        );
    }

    // To avoid spacing issues, populate with empty cells along the checkbox column
    if (!props.hideCheckboxCell && sectionContext === "head-custom" && isMultiSelect) {
        extraCols.push(<Cell key={"--checkbox"}></Cell>);
    }

    if (!props.hideCheckboxCell && sectionContext === "foot" && isMultiSelect) {
        extraCols.push(<Cell key={"--checkbox"}></Cell>);
    }

    const childrenWithContext = provideLeafColumns(
        [extraCols, props.children],
        props._columns ?? columnContext.leafColumns,
    );

    // TODO: Nicely allow text selection AND click select. See old table

    if (rowIsSelectable && props.rowKey === undefined) {
        console.warn("`rowKey` prop is required for keyboard navigation of selectable rows");
    }

    const hasFocus = Boolean(rowSelectContext && rowSelectContext.currentFocus === props.rowKey);
    const focusVisible = Boolean(hasFocus && rowSelectContext?.focusVisible);

    return (
        <tr
            {...baseProps}
            ref={ref}
            data-focus-visible={focusVisible ? "" : undefined}
            data-selected={isSelected ? "" : undefined}
            className={resolveClassNames(baseProps.className, {
                // Pinned cells mirror the row's hover/selection background through this group
                "group/row": rowIsSelectable,
                "font-normal": sectionContext === "body",
                "font-extrabold": sectionContext !== "body",
                "text-neutral-subtle": true,
                "hover:bg-neutral-hover": rowIsSelectable && !isSelected,
                // Follows the EDS Table pattern: selected rows get a muted fill and keep the regular text color
                "bg-accent hover:bg-accent-hover": isSelected,
            })}
            onClick={(evt) => {
                if (!rowIsSelectable) return;
                if (props.rowKey === undefined) return console.warn("Missing row identifier key");

                if (!evt.defaultPrevented) toggleSelection(props.rowKey);
                rowSelectContext?.focusRow(props.rowKey);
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
