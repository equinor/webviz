import React from "react";

export const TableSectionContext = React.createContext<"head-auto" | "head-custom" | "body" | "foot">("body");

export function useTableSectionContext(): "head-auto" | "head-custom" | "body" | "foot" {
    return React.useContext(TableSectionContext);
}
