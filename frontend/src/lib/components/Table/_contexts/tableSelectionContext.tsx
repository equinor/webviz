import React from "react";

import type { SelectionState } from "../typesAndEnums";

export type SelectionContextType = {
    allKeys: unknown[];
    selectedKeys: unknown[];
    disabledKeys: unknown[];

    selectionState: SelectionState;

    isSelectable: boolean;
    isSingleSelect: boolean;
    isMultiSelect: boolean;

    registerKeys: (keys: unknown[]) => void;
    registerDisabledKeys: (keys: unknown[]) => void;

    setSelectedKeys: (keys: unknown[]) => void;
    select: (key: unknown) => void;
    deselect: (key: unknown) => void;
    toggleSelection: (key: unknown) => void;
    selectAll: () => void;
    deselectAll: () => void;
};

export const SelectionContext = React.createContext<SelectionContextType | undefined>(undefined);

export function useSelectionContext(): SelectionContextType {
    const context = React.useContext(SelectionContext);
    if (!context) {
        throw new Error("useSelection must be used within SelectionProvider");
    }
    return context;
}
