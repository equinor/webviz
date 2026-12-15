import type {
    InplaceVolumesStatisticalTableDataPerFluidSelection_api,
    InplaceVolumesTableDataPerFluidSelection_api,
} from "@api";
import { InplaceVolumesStatistic_api } from "@api";
import type { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";

import type { DroppedFluidSelection, UnmatchedDeltaRows } from "./deltaTableUtils";
import type { Column } from "./Table";

export type SensitivityCaseIdent = { sensitivityName: string; caseName: string };

export const SENSITIVITY_CASE_IDENT_SCHEMA = {
    properties: {
        sensitivityName: { type: "string" },
        caseName: { type: "string" },
    },
} as const;

export type InplaceVolumesTableData = {
    ensembleIdent: RegularEnsembleIdent | DeltaEnsembleIdent;
    tableName: string;
    sensitivityCase?: SensitivityCaseIdent | null;
    data: InplaceVolumesTableDataPerFluidSelection_api;
};

export type InplaceVolumesStatisticalTableData = {
    ensembleIdent: RegularEnsembleIdent | DeltaEnsembleIdent;
    tableName: string;
    sensitivityCase?: SensitivityCaseIdent | null;
    data: InplaceVolumesStatisticalTableDataPerFluidSelection_api;
};

/** Fluid selections excluded from a delta ensemble's difference, per source table. */
export type DeltaDroppedFluidSelections = {
    ensembleIdent: DeltaEnsembleIdent;
    tableName: string;
    fluidSelections: DroppedFluidSelection[];
};

/** Selector tuples excluded from a delta inner join, per source table. */
export type DeltaUnmatchedRows = {
    ensembleIdent: DeltaEnsembleIdent;
    tableName: string;
    rows: UnmatchedDeltaRows[];
};

export enum TableType {
    PER_REALIZATION = "PER_REALIZATION",
    STATISTICAL = "STATISTICAL",
}

export const TableTypeToStringMapping = {
    [TableType.PER_REALIZATION]: "Per realization",
    [TableType.STATISTICAL]: "Statistical",
};

// Enum defining keys to identify the origin of the table data received from the API.
// - Each query fetch table data for pair: ensemble + table name
// - The query result: Table data per fluid
export enum TableOriginKey {
    ENSEMBLE = "ENSEMBLE",
    TABLE_NAME = "TABLE_NAME",
    FLUID = "FLUID",
    SENSITIVITY = "SENSITIVITY",
}

// Properties that are only defined for one specific fluid. The backend discards these results when
// the fluids are summed, so the data must be grouped by FLUID for them to be computed at all.
export const FLUID_SPECIFIC_RESULT_NAMES: Record<string, string> = {
    BO: "oil",
    BG: "gas",
};

export function isFluidSpecificResultName(resultName: string | null): boolean {
    return resultName !== null && resultName in FLUID_SPECIFIC_RESULT_NAMES;
}

// Temporary fallback until the backend reports units per response. These known ratios and fractions
// should be displayed without SI prefixes; unit metadata should eventually replace this name-based list.
const DIMENSIONLESS_RESULT_NAMES: readonly string[] = ["NTG", "PORO", "PORO_NET", "SW", "BO", "BG", "FACIES_FRACTION"];

export function isDimensionlessResultName(resultName: string | null): boolean {
    return resultName !== null && DIMENSIONLESS_RESULT_NAMES.includes(resultName);
}

export type StatisticalColumns = Partial<{
    [key in InplaceVolumesStatistic_api]: Column<number>;
}>;

export type StatisticalTableColumnData = {
    // Statistical tables has two types of columns:
    // - Non statistical columns: Column with name and row values (e.g. ensemble, table, fluid, etc.)
    // - Statistical columns: Map with result name as key, and its statistical columns as value. One column per statistical type (e.g. mean, min, max, etc.)
    nonStatisticalColumns: Column[];
    resultStatisticalColumns: Map<string, StatisticalColumns>;
};

export const INPLACE_VOLUMES_STATISTICS_DISPLAY_ORDER: readonly InplaceVolumesStatistic_api[] = [
    InplaceVolumesStatistic_api.MEAN,
    InplaceVolumesStatistic_api.P90,
    InplaceVolumesStatistic_api.P50,
    InplaceVolumesStatistic_api.P10,
    InplaceVolumesStatistic_api.MIN,
    InplaceVolumesStatistic_api.MAX,
    InplaceVolumesStatistic_api.STDDEV,
];

export const InplaceVolumesStatisticEnumToStringMapping: Record<InplaceVolumesStatistic_api, string> = {
    [InplaceVolumesStatistic_api.MEAN]: "Mean",
    [InplaceVolumesStatistic_api.P90]: "P90",
    [InplaceVolumesStatistic_api.P50]: "P50",
    [InplaceVolumesStatistic_api.P10]: "P10",
    [InplaceVolumesStatistic_api.MIN]: "Min",
    [InplaceVolumesStatistic_api.MAX]: "Max",
    [InplaceVolumesStatistic_api.STDDEV]: "Stddev",
};
