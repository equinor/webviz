import type { ReactNode } from "react";
import React from "react";

import { useOptInControlledValue } from "@lib/hooks/useOptInControlledValue";

import type { TableSelectionContextType } from "../_contexts/tableSelectionContext";
import { TableSelectionContext } from "../_contexts/tableSelectionContext";

export type SelectProps<TKey = unknown> =
    | {
          disableSelectAll?: never;
          selectable?: boolean;
          rowSelection?: null | TKey;
          onChangeRowSelection?: (selection: null | any) => void;
      }
    | {
          selectable: "multiple";
          disableSelectAll?: boolean;
          rowSelection?: TKey[];
          onChangeRowSelection?: (rowKey: any[]) => void;
      };

export function SelectionWrapper(props: SelectProps & { children?: ReactNode }) {
    const { selectable, onChangeRowSelection } = props;

    const selectStateArray = React.useMemo(() => {
        if (Array.isArray(props.rowSelection)) return props.rowSelection;
        if (props.rowSelection != null) return [props.rowSelection];
        if (props.rowSelection === null) return [];
        return props.rowSelection;
    }, [props.rowSelection]);

    const handleInternalSelectChange = React.useCallback(
        function handleInternalSelectChange(newSelect: unknown[]) {
            if (!selectable || !onChangeRowSelection) return;
            if (selectable === "multiple") return onChangeRowSelection(newSelect);
            if (!newSelect.length) return onChangeRowSelection(null);

            return onChangeRowSelection(newSelect[0]);
        },
        [onChangeRowSelection, selectable],
    );

    const [rowSelectState, setSelectedRows] = useOptInControlledValue<unknown[]>(
        [],
        selectStateArray,
        handleInternalSelectChange,
    );
    const [keys, setKeys] = React.useState<unknown[]>([]);
    const [disabledKeys, setDisabledKeys] = React.useState<unknown[]>([]);

    const selectionState = React.useMemo(() => {
        if (rowSelectState.length === 0) return "none";
        // We assume select state is properly handled by consumers: it will
        // only contain enabled keys, so we can forego complex comparators
        if (rowSelectState.length < keys.length - disabledKeys.length) return "intermediate";
        return "all";
    }, [disabledKeys.length, keys.length, rowSelectState.length]);

    function select(key: unknown) {
        if (keys.includes(key) && !disabledKeys.includes(key)) {
            if (selectable === "multiple") {
                setSelectedRows([...rowSelectState, key]);
            } else {
                setSelectedRows([key]);
            }
        }
    }

    function deselect(key: unknown) {
        setSelectedRows(rowSelectState.filter((k) => k !== key));
    }

    function toggleSelection(key: unknown) {
        if (rowSelectState.includes(key)) {
            deselect(key);
        } else {
            select(key);
        }
    }

    const value: TableSelectionContextType = {
        allKeys: keys,
        selectedKeys: rowSelectState,
        disabledKeys: disabledKeys,

        selectionState: selectionState,

        isSelectable: !!selectable,

        isSingleSelect: selectable === true,
        isMultiSelect: selectable === "multiple",

        registerKeys: setKeys,
        registerDisabledKeys: setDisabledKeys,

        select: select,
        deselect: deselect,
        toggleSelection: toggleSelection,
        setSelectedKeys: setSelectedRows,

        selectAll: () => {
            if (selectable === "multiple" && !props.disableSelectAll) {
                setSelectedRows(keys.filter((key) => !disabledKeys.includes(key)));
            }
        },

        deselectAll: () => {
            setSelectedRows([]);
        },
    };

    return <TableSelectionContext.Provider value={value}>{props.children}</TableSelectionContext.Provider>;
}
