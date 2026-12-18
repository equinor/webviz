import React from "react";

export type TableRowFocusContextType = {
    focusVisible: boolean;
    currentFocus: unknown;
    focusRow: (rowKey: any) => void;
};

export const TableRowFocusContext = React.createContext<TableRowFocusContextType | null>(null);

export function useTableRowFocusContext(): TableRowFocusContextType | null {
    const context = React.useContext(TableRowFocusContext);

    return context;
}
