import React from "react";

import { useComponentSize } from "@lib/components/_shared/contexts/componentSizeContext";
import { withDefaults } from "@lib/components/_shared/utils/defaultProps";
import { getNextTextSize, getTextSizeForSelectableSize } from "@lib/components/_shared/utils/size";
import { resolveWrapperProps, type ComponentWrapperProps } from "@lib/components/_shared/utils/wrapperProps";
import { Typography } from "@lib/components/Typography";
import { Virtualization } from "@lib/components/Virtualization";
import { ensureKeyboardSelectionInView, handleListKeyboardNavigation } from "@lib/utils/listKeyboardNavigation";

import { useTableColumnContext } from "../_contexts/tableColumnContext";
import { useTableRootContext } from "../_contexts/tableRootContext";
import { TableRowFocusContext } from "../_contexts/tableRowFocusContext";
import { TableSectionContext } from "../_contexts/tableSectionContext";
import { useSelectionContext } from "../_contexts/tableSelectionContext";
import { ROW_HEIGHT_PX, ROW_HEIGHT_PX_COMPACT } from "../constants";

import { Cell } from "./cell";
import type { TableRowProps } from "./row";
import { Row } from "./row";

type RowRenderFunc<TRow> = (row: TRow, props: TableRowProps, index: number) => React.ReactNode;
type NodeOrRowRenderFunc<TRow> =
    | RowRenderFunc<TRow>
    | React.ReactNode
    | Iterable<RowRenderFunc<TRow> | React.ReactNode>;

export type TableBodyProps<TRow> = {
    pageSize?: number;
    rows?: TRow[];

    /**
     * @default "id"
     */
    getRowKey?: string | ((row: TRow) => unknown);
    /**
     * @default "disabled"
     */
    getRowDisabled?: string | ((row: TRow) => boolean);

    /** Message shown when the table has no data rows. Set to `false` to disable. @default "No data found" */
    emptyMessage?: string | false;
    /** The table rows. */
    children?: NodeOrRowRenderFunc<TRow>;
} & Omit<ComponentWrapperProps<React.HTMLAttributes<HTMLTableSectionElement>>, "children">;

const DEFAULT_PROPS = {
    emptyMessage: "No data found",
    getRowKey: "id",
    getRowDisabled: "disabled",
    rows: [],
} satisfies Partial<TableBodyProps<any>>;

export function BodyComp<TRow>(
    props: TableBodyProps<TRow>,
    ref: React.ForwardedRef<HTMLTableSectionElement>,
): React.ReactNode {
    const defaultedProps = withDefaults(props, DEFAULT_PROPS);
    const baseProps = resolveWrapperProps(defaultedProps, "emptyMessage", "pageSize");

    const { tableBodyHeight, overflowWrapperRef, compact } = useTableRootContext();
    const { selectedKeys, isMultiSelect, isSelectable, registerDisabledKeys, registerKeys, setSelectedKeys } =
        useSelectionContext();

    const componentSize = useComponentSize();

    const innerRef = React.useRef<HTMLTableSectionElement>(null);
    React.useImperativeHandle(ref, () => innerRef.current as HTMLTableSectionElement);

    const [focusedRowIndex, setFocusedRowIndex] = React.useState(0);
    const [selectAnchorIndex, setSelectAnchorIndex] = React.useState(0);
    const [virtualizationStartIndex, setVirtualizationStartIndex] = React.useState(0);
    const [reportedVirtualizationStartIndex, setReportedVirtualizationStartIndex] = React.useState<number>(0);

    const [focusVisible, setFocusVisible] = React.useState(false);

    const [rowKeys, disabledKeys, disabledIndices] = React.useMemo(() => {
        const rowKeys: unknown[] = [];
        const disabledKeys: unknown[] = [];
        const disabledIndices: number[] = [];

        defaultedProps.rows.forEach((row, i) => {
            const rowKey = getByFunctionOrKey(defaultedProps.getRowKey, row);
            const disabled = getByFunctionOrKey(defaultedProps.getRowDisabled, row);

            if (disabled) disabledIndices.push(i);
            if (disabled) disabledKeys.push(rowKey);
            rowKeys.push(rowKey);
        });

        return [rowKeys, disabledKeys, disabledIndices];
    }, [defaultedProps.getRowDisabled, defaultedProps.getRowKey, defaultedProps.rows]);

    React.useEffect(() => {
        registerKeys(rowKeys);
        registerDisabledKeys(disabledKeys);
    }, [disabledKeys, registerDisabledKeys, registerKeys, rowKeys]);

    const focusedKey = rowKeys[focusedRowIndex];
    const rowHeightPx = compact ? ROW_HEIGHT_PX_COMPACT[componentSize] : ROW_HEIGHT_PX[componentSize];

    const pageSize = defaultedProps.pageSize ?? Math.floor(tableBodyHeight / rowHeightPx);

    const handleKeyDown = React.useCallback(
        function handleKeyDown(evt: React.KeyboardEvent) {
            if (!isSelectable) return;

            const res = handleListKeyboardNavigation({
                event: evt,
                listItems: rowKeys,
                selectedItems: selectedKeys,
                currentFocusIndex: focusedRowIndex,
                currentAnchorIndex: selectAnchorIndex,
                pageSize: pageSize,
                disabledIndices: disabledIndices,
                // TODO: Discuss if select and table should have the same behaviors
                selectOnFocusMove: false,
                toggleOnSelect: true,
                allowMultiselect: isMultiSelect,
            });

            if (res.newFocusIndex !== undefined) {
                setFocusVisible(true);
                setFocusedRowIndex(res.newFocusIndex);
                setVirtualizationStartIndex(
                    ensureKeyboardSelectionInView(reportedVirtualizationStartIndex, res.newFocusIndex, pageSize),
                );
            }

            if (res.newAnchorIndex !== undefined) {
                setSelectAnchorIndex(res.newAnchorIndex);
            }

            if (res.newSelection !== undefined) {
                setSelectedKeys(res.newSelection);
            }
        },
        [
            isSelectable,
            rowKeys,
            selectedKeys,
            focusedRowIndex,
            selectAnchorIndex,
            pageSize,
            disabledIndices,
            isMultiSelect,
            reportedVirtualizationStartIndex,
            setSelectedKeys,
        ],
    );

    const handleFocusRow = React.useCallback(
        function handleFocusRow(rowKey: string) {
            const newIndex = rowKeys.indexOf(rowKey);

            setFocusedRowIndex(newIndex);
            setSelectAnchorIndex(newIndex);

            setVirtualizationStartIndex(
                ensureKeyboardSelectionInView(reportedVirtualizationStartIndex, newIndex, pageSize),
            );
        },
        [pageSize, reportedVirtualizationStartIndex, rowKeys],
    );

    let listRenders = 0;
    function renderChildren(children: NodeOrRowRenderFunc<TRow>): React.ReactNode {
        if (Array.isArray(children)) return children.map(renderChildren);
        if (typeof children !== "function") return children as React.ReactNode;
        if (listRenders++ > 0) {
            console.warn(
                "[Table.Body] The `children` prop is a function, but it was called more than once. This is not supported and may lead to unexpected behavior. Please ensure that the `children` function is only called once.",
            );
            return null;
        }

        return (
            <Virtualization
                containerRef={overflowWrapperRef}
                items={defaultedProps.rows}
                direction="vertical"
                placeholderComponent="tr"
                itemSize={rowHeightPx}
                startIndex={virtualizationStartIndex}
                onScroll={setReportedVirtualizationStartIndex}
                renderItem={(r, i) =>
                    children(r, getRowProps(r, defaultedProps.getRowKey, defaultedProps.getRowDisabled), i)
                }
            />
        );
    }

    return (
        <tbody
            {...baseProps}
            ref={innerRef}
            className="focus:outline-none"
            tabIndex={isSelectable ? 0 : undefined}
            onKeyDown={handleKeyDown}
            onClick={() => setFocusVisible(false)}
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
                <TableSectionContext.Provider value="body">
                    {renderChildren(defaultedProps.children)}
                </TableSectionContext.Provider>
            </TableRowFocusContext.Provider>
            <NoDataRow message={defaultedProps.emptyMessage} />
        </tbody>
    );
}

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

function getByFunctionOrKey<TRow, V>(keyOrFunction: string | ((row: TRow) => V), row: TRow): V {
    if (typeof keyOrFunction === "function") {
        return keyOrFunction(row);
    }

    if (typeof row === "object" && row !== null) {
        return Object(row)[keyOrFunction];
    }

    throw new Error(`Row is not an object, cannot get key "${keyOrFunction}"`);
}

function getRowProps(
    row: any,
    getRowKey: string | ((row: any) => unknown),
    getRowDisabled: string | ((row: any) => boolean),
) {
    return {
        rowKey: getByFunctionOrKey(getRowKey, row),
        disabled: getByFunctionOrKey(getRowDisabled, row),
    };
}

export const Body = React.forwardRef(BodyComp) as <TRow>(
    props: TableBodyProps<TRow> & { ref?: React.ForwardedRef<HTMLTableSectionElement> },
) => React.ReactElement;
