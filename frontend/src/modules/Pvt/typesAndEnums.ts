import type { PvtData_api } from "@api";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { KeyedQueryResult } from "@framework/utils/queryUtils";

import type { PvtDataAccessor } from "./utils/PvtDataAccessor";

export enum GroupBy {
    ENSEMBLE = "ensemble",
    PVT_NUM = "pvtNum",
}

export enum PressureDependentVariable {
    FORMATION_VOLUME_FACTOR = "formationVolumeFactor",
    DENSITY = "density",
    VISCOSITY = "viscosity",
    FLUID_RATIO = "fluidRatio",
}

export const PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME: Record<PressureDependentVariable, string> = {
    [PressureDependentVariable.FORMATION_VOLUME_FACTOR]: "Formation Volume Factor",
    [PressureDependentVariable.DENSITY]: "Density",
    [PressureDependentVariable.VISCOSITY]: "Viscosity",
    [PressureDependentVariable.FLUID_RATIO]: "Fluid Ratio",
};

export enum PhaseType {
    OIL = "Oil",
    GAS = "Gas",
    WATER = "Water",
}

export const PHASE_TO_DISPLAY_NAME: Record<PhaseType, string> = {
    [PhaseType.OIL]: "Oil (PVTO)",
    [PhaseType.GAS]: "Gas (PVTG)",
    [PhaseType.WATER]: "Water (PVTW)",
};

export type Phase = {
    name: string;
    phaseType: PhaseType;
};

export type PvtTableCollection = {
    ensembleIdent: RegularEnsembleIdent;
    realization: number;
    tables: PvtData_api[];
};

export type CombinedPvtDataResult = {
    tableCollections: PvtTableCollection[];
    queryResults: KeyedQueryResult<PvtData_api[], Error>[];
    isFetching: boolean;
    allQueriesFailed: boolean;
};

export type PvtDataAccessorWithStatus = {
    pvtDataAccessor: PvtDataAccessor | null;
    isFetching: boolean;
    allQueriesFailed: boolean;
};
