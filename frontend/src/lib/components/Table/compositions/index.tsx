import { CopyCellValue } from "./copyCellValue";
import { PendingRow, PendingRows } from "./pendingRows";

export type { PendingRowsProps } from "./pendingRows";

export const TableCompositions = {
    PendingRows,
    PendingRow,
    CopyCellValue,
} as const;
