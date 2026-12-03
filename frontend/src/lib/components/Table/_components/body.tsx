import React from "react";

import { useComponentSize } from "@lib/components/_shared/contexts/componentSizeContext";
import { withDefaults } from "@lib/components/_shared/utils/defaultProps";
import { getNextTextSize, getTextSizeForSelectableSize } from "@lib/components/_shared/utils/size";
import { resolveWrapperProps, type ComponentWrapperProps } from "@lib/components/_shared/utils/wrapperProps";
import { Typography } from "@lib/components/Typography";
import { handleListKeyboardNavigation } from "@lib/utils/listKeyboardNavigation";

import { useTableColumnContext } from "../_contexts/tableColumnContext";
import { useTableRootContext } from "../_contexts/tableRootContext";
import { TableRowFocusContext } from "../_contexts/tableRowFocusContext";
import { TableSectionContext } from "../_contexts/tableSectionContext";

import { Cell } from "./cell";
import { Row } from "./row";

export type TableBodyProps = {
    selectableKeys?: string[];
    disabledSelectableIndices?: number[];
    pageSize?: number;

    /** Message shown when the table has no data rows. Set to `false` to disable. @default "No data found" */
    emptyMessage?: string | false;
    /** The table rows. */
    children?: React.ReactNode;
} & ComponentWrapperProps<React.HTMLAttributes<HTMLTableSectionElement>>;

const DEFAULT_PROPS = {
    emptyMessage: "No data found",
    selectableKeys: [],
    disabledSelectableIndices: [],
    pageSize: 10,
} satisfies Partial<TableBodyProps>;

export const Body = React.forwardRef<HTMLTableSectionElement, TableBodyProps>(
    function Body(props, ref): React.ReactNode {
        const defaultedProps = withDefaults(props, DEFAULT_PROPS);
        const baseProps = resolveWrapperProps(defaultedProps, "emptyMessage");
        const { selectable, rowSelection, setRowSelection } = useTableRootContext();

        const [focusedRowIndex, setFocusedRowIndex] = React.useState(0);
        const [selectAnchorIndex, setSelectAnchorIndex] = React.useState(0);

        if (selectable && !props.selectableKeys) {
            console.warn(
                "[Table.Body] `selectableKeys` prop is required for keyboard navigation when the table is selectable.",
            );
        }

        const focusedKey = defaultedProps.selectableKeys[focusedRowIndex];

        const [focusVisible, setFocusVisible] = React.useState(false);

        const handleKeyDown = React.useCallback(
            function handleKeyDown(evt: React.KeyboardEvent) {
                if (!selectable) return;

                const res = handleListKeyboardNavigation({
                    event: evt,
                    listItems: defaultedProps.selectableKeys,
                    selectedItems: rowSelection,
                    currentFocusIndex: focusedRowIndex,
                    currentAnchorIndex: selectAnchorIndex,
                    pageSize: defaultedProps.pageSize,
                    disabledIndices: defaultedProps.disabledSelectableIndices,
                    // TODO: Discuss if select and table should have the same behaviors
                    selectOnFocusMove: false,
                    toggleOnSelect: true,
                    allowMultiselect: selectable === "multiple",
                });

                if (res.newFocusIndex !== undefined) {
                    setFocusedRowIndex(res.newFocusIndex);
                    // TODO: Make root scroll to show row...
                    // setVirtualizationStartIndex((prev) =>
                    //     ensureKeyboardSelectionInView(
                    //         prev,
                    //         reportedVirtualizationStartIndex,
                    //         focusIdx,
                    //         defaultedProps.pageSize,
                    //     ),
                    // );
                }

                if (res.newAnchorIndex !== undefined) {
                    setSelectAnchorIndex(res.newAnchorIndex);
                }

                if (res.newSelection !== undefined) {
                    setRowSelection(res.newSelection);
                }
            },
            [
                defaultedProps.disabledSelectableIndices,
                defaultedProps.pageSize,
                defaultedProps.selectableKeys,
                focusedRowIndex,
                rowSelection,
                selectAnchorIndex,
                selectable,
                setRowSelection,
            ],
        );

        const handleFocusRow = React.useCallback(
            function handleFocusRow(rowKey: string) {
                const newIndex = defaultedProps.selectableKeys.indexOf(rowKey);

                setFocusedRowIndex(newIndex);
                setSelectAnchorIndex(newIndex);
            },
            [defaultedProps.selectableKeys],
        );

        return (
            <tbody
                {...baseProps}
                ref={ref}
                className="focus:outline-none"
                tabIndex={selectable ? 0 : undefined}
                onKeyDown={handleKeyDown}
                onFocus={() => setFocusVisible(true)}
                onBlur={() => setFocusVisible(false)}
            >
                <TableRowFocusContext.Provider
                    value={{
                        focusVisible: focusVisible,
                        currentFocus: focusedKey,
                        focusRow: handleFocusRow,
                    }}
                >
                    <TableSectionContext.Provider value="body">{defaultedProps.children}</TableSectionContext.Provider>
                </TableRowFocusContext.Provider>
                <NoDataRow message={defaultedProps.emptyMessage} />
            </tbody>
        );
    },
);

function NoDataRow(props: { message: string | false }) {
    const columnContext = useTableColumnContext();
    const size = useComponentSize();
    const textSize = getTextSizeForSelectableSize(size);

    if (props.message === false || props.message === "") return null;

    return (
        <Row layoutClassName="not-only:hidden" selectable={false}>
            <Cell colSpan={columnContext.leafCount}>
                <Typography italic layoutClassName="opacity-50" size={getNextTextSize(textSize, 1)}>
                    {props.message}
                </Typography>
            </Cell>
        </Row>
    );
}
