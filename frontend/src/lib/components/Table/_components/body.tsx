import React from "react";

import { Key } from "ts-key-enum";

import { useComponentSize } from "@lib/components/_shared/contexts/componentSizeContext";
import { withDefaults } from "@lib/components/_shared/utils/defaultProps";
import { getNextTextSize, getTextSizeForSelectableSize } from "@lib/components/_shared/utils/size";
import { resolveWrapperProps, type ComponentWrapperProps } from "@lib/components/_shared/utils/wrapperProps";
import { Typography } from "@lib/components/Typography";
import type { VirtualizationProps } from "@lib/components/Virtualization";
import { Virtualization } from "@lib/components/Virtualization";
import { ensureKeyboardSelectionInView, handleListKeyboardNavigation } from "@lib/utils/listKeyboardNavigation";

import { useTableColumnContext } from "../_contexts/tableColumnContext";
import { useTableRootContext } from "../_contexts/tableRootContext";
import { TableRowFocusContext } from "../_contexts/tableRowFocusContext";
import { TableSectionContext } from "../_contexts/tableSectionContext";
import { useTableSelectionContext } from "../_contexts/tableSelectionContext";
import { ROW_HEIGHT_PX, ROW_HEIGHT_PX_COMPACT } from "../constants";

import { Cell } from "./cell";
import type { TableRowProps } from "./row";
import { Row } from "./row";

export type RowRenderContext<TRow> = {
    row: TRow;
    index: number;
    isFocused: boolean;
    isFocusVisible: boolean;
    isSelected: boolean;
    isSelectable: boolean;
};

export type RowRenderFunc<TRow> = (props: TableRowProps, ctx: RowRenderContext<TRow>) => React.ReactNode;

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
    getRowKey?: string | ((row: TRow, idx: number) => unknown);
    /**
     * @default "disabled"
     */
    getRowDisabled?: string | ((row: TRow, idx: number) => boolean);

    /** Message shown when the table has no data rows. Set to `false` to disable. @default "No data found" */
    emptyMessage?: string | false;
    /** The table rows. */
    children?: NodeOrRowRenderFunc<TRow>;
    virtualizationProps?: Partial<Pick<VirtualizationProps, "startIndex" | "onScroll" | "itemSize">>;
} & Omit<ComponentWrapperProps<React.HTMLAttributes<HTMLTableSectionElement>>, "children">;

const DEFAULT_PROPS = {
    emptyMessage: "No data found",
    getRowKey: "id",
    getRowDisabled: "disabled",
    rows: [],
    virtualizationProps: {},
} satisfies Partial<TableBodyProps<any>>;

export function BodyComp<TRow>(
    props: TableBodyProps<TRow>,
    ref: React.ForwardedRef<HTMLTableSectionElement>,
): React.ReactNode {
    const defaultedProps = withDefaults(props, DEFAULT_PROPS);
    const baseProps = resolveWrapperProps(
        defaultedProps,
        "emptyMessage",
        "pageSize",
        "rows",
        "getRowKey",
        "getRowDisabled",
        "virtualizationProps",
    );

    const { tableBodyHeight, overflowWrapperRef, compact } = useTableRootContext();
    const { selectedKeys, isMultiSelect, isSelectable, registerDisabledKeys, registerKeys, setSelectedKeys } =
        useTableSelectionContext();

    const componentSize = useComponentSize();

    const hasHadPointerDownRef = React.useRef(false);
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
            const rowKey = getByFunctionOrKey(defaultedProps.getRowKey, row, i);
            const disabled = getByFunctionOrKey(defaultedProps.getRowDisabled, row, i);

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
            // Rows might have interactive elements (e.g. action buttons); these
            if (evt.target !== innerRef.current && [" ", Key.Enter].includes(evt.key)) return;
            if (!isSelectable || evt.defaultPrevented) return;

            // Note: even if "select all" has been disabled, we still accept ctrl+a here, as a "select all visible rows"
            const res = handleListKeyboardNavigation({
                event: evt,
                listItems: rowKeys,
                selectedItems: selectedKeys,
                currentFocusIndex: focusedRowIndex,
                currentAnchorIndex: selectAnchorIndex,
                pageSize: pageSize,
                disabledIndices: disabledIndices,
                allowMultiselect: isMultiSelect,
                selectOnFocusMove: false,
            });

            if (res.newFocusIndex !== undefined) {
                setFocusVisible(true);
                setFocusedRowIndex(res.newFocusIndex);
                setVirtualizationStartIndex(
                    ensureKeyboardSelectionInView(reportedVirtualizationStartIndex, res.newFocusIndex, pageSize),
                );

                // Occasionally, nested items (such as action buttons) might have grabbed focus. We re-grab focus to more closely resemble proper aria
                innerRef.current?.focus();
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
                {...defaultedProps.virtualizationProps}
                onScroll={(s, e) => {
                    setReportedVirtualizationStartIndex(s);
                    defaultedProps.virtualizationProps.onScroll?.(s, e);
                }}
                renderItem={(r, i) => {
                    const props = getRowProps(r, i, defaultedProps.getRowKey, defaultedProps.getRowDisabled);
                    const context: RowRenderContext<TRow> = {
                        row: r,
                        index: i,
                        isFocused: focusedKey === props.rowKey,
                        isFocusVisible: focusVisible && focusedKey === props.rowKey,
                        isSelected: selectedKeys.includes(props.rowKey),
                        isSelectable: props.selectable ?? isSelectable,
                    };

                    return <React.Fragment key={String(props.rowKey)}>{children(props, context)}</React.Fragment>;
                }}
            />
        );
    }

    return (
        <tbody
            {...baseProps}
            ref={innerRef}
            className="focus:outline-none"
            tabIndex={isSelectable ? 0 : undefined}
            // We track mouse interaction to avoid flashing a focus ring when clicking into the table.
            // Keep event order in mind:
            //  - pointerDown    -> focus -> click
            //  - keydown("tab") -> blur
            onPointerDown={() => (hasHadPointerDownRef.current = true)}
            onClick={() => setFocusVisible(false)}
            onFocus={() => setFocusVisible(!hasHadPointerDownRef.current)}
            onBlur={() => setFocusVisible(false)}
            onKeyDown={(evt) => {
                hasHadPointerDownRef.current = false;
                setFocusVisible(true);
                handleKeyDown(evt);
            }}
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
        <Row hideCheckboxCell layoutClassName="not-only:hidden " selectable={false}>
            <Cell colSpan={columnContext.leafCount}>
                <Typography italic layoutClassName="opacity-50" size={getNextTextSize(textSize, 1)}>
                    {props.message}
                </Typography>
            </Cell>
        </Row>
    );
}

function getByFunctionOrKey<TRow, V>(
    keyOrFunction: string | ((row: TRow, i: number) => V),
    row: TRow,
    i: number,
): V | undefined {
    if (typeof keyOrFunction === "function") {
        return keyOrFunction(row, i);
    }

    if (typeof row === "object" && row !== null) {
        return Object(row)[keyOrFunction];
    }

    return undefined;
}

function getRowProps(
    row: any,
    index: number,
    getRowKey: string | ((row: any, i: number) => unknown),
    getRowDisabled: string | ((row: any, i: number) => boolean),
) {
    const disabled = getByFunctionOrKey(getRowDisabled, row, index);
    const rowKey = getByFunctionOrKey(getRowKey, row, index);

    return {
        rowKey: rowKey,
        selectable: disabled !== undefined ? !disabled : undefined,
    };
}

export const Body = React.forwardRef(BodyComp) as <TRow>(
    props: TableBodyProps<TRow> & { ref?: React.ForwardedRef<HTMLTableSectionElement> },
) => React.ReactElement;
