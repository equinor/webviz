import React from "react";

import { useComponentSize } from "@lib/components/_shared/contexts/componentSizeContext";
import { getNextComponentSize } from "@lib/components/_shared/utils/size";
import { Checkbox } from "@lib/components/Checkbox";

import { useTableRootContext } from "../_contexts/tableRootContext";
import { useTableSectionContext } from "../_contexts/tableSectionContext";
import { useTableSelectionContext } from "../_contexts/tableSelectionContext";

export type CheckboxCellProps = {
    disabled?: boolean;
    rowKey?: unknown;
};

export function TableCheckbox(props: CheckboxCellProps): React.ReactNode {
    const { compact } = useTableRootContext();
    const { selectedKeys, selectionState, isMultiSelect, deselectAll, selectAll } = useTableSelectionContext();
    const sectionContext = useTableSectionContext();
    const size = useComponentSize();

    const checkboxSize = compact ? getNextComponentSize(size, -1) : size;

    if (!isMultiSelect) return null;

    if (sectionContext === "body") {
        return (
            <Checkbox
                aria-label={`Select ${String(props.rowKey ?? "row")}`}
                disabled={props.disabled}
                size={checkboxSize}
                tabIndex={-1}
                checked={props.rowKey !== undefined && selectedKeys.includes(props.rowKey)}
                // No event listener needed; it's handled by the row's onClick
                onClick={(e) => {
                    e.preventBaseUIHandler();
                }}
            />
        );
    }

    if (sectionContext === "head-auto") {
        return (
            <Checkbox
                aria-label="Select all rows"
                checked={selectionState === "all"}
                indeterminate={selectionState === "intermediate"}
                size={checkboxSize}
                onClick={() => {
                    if (selectionState === "all") deselectAll();
                    else selectAll();
                }}
            />
        );
    }
}
