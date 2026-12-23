import type { RftObservation_api, RftObservations_api, RftRealizationData_api } from "@api";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { KeyedQueryResult } from "@framework/utils/queryUtils";

export enum RftStatistic {
    MIN = "min",
    P90 = "p90",
    P50 = "p50",
    MEAN = "mean",
    P10 = "p10",
    MAX = "max",
}

export const RFT_STATISTIC_LABELS: Record<RftStatistic, string> = {
    [RftStatistic.MIN]: "Min",
    [RftStatistic.P90]: "P90",
    [RftStatistic.P50]: "P50",
    [RftStatistic.MEAN]: "Mean",
    [RftStatistic.P10]: "P10",
    [RftStatistic.MAX]: "Max",
};

export type VisualizationSettings = {
    showIndividualRealizations: boolean;
    showStatisticalLines: boolean;
    showStatisticalFan: boolean;
    showObservations: boolean;
    selectedStatistics: RftStatistic[];
};

/** A setting's value together with whether it is valid in the current context (e.g. exists in the selected ensembles). */
export type SettingValueWithValidity<TValue> = {
    value: TValue;
    isValidInContext: boolean;
};

/**
 * A setting's value and validity, plus whether the value is still loading. Used for values that depend on
 * async data, such as the effective timestamp (the dashboard setting's time while that is active, otherwise
 * the module's own selection).
 */
export type SettingValueWithValidityAndLoading<TValue> = SettingValueWithValidity<TValue> & {
    isLoading: boolean;
};

export type RftEnsembleRealizationData = {
    ensembleIdent: RegularEnsembleIdent;
    data: RftRealizationData_api[];
};

export type RftEnsembleObservationsData = {
    ensembleIdent: RegularEnsembleIdent;
    observations: RftObservations_api[];
};

export type RftEnsembleObservationRows = {
    ensembleIdent: RegularEnsembleIdent;
    observations: RftObservation_api[];
};

export type RftRealizationCurve = {
    ensembleIdent: RegularEnsembleIdent;
    realization: number;
    depths: number[];
    values: number[];
};

export type RftDataAccessorLike = {
    getEntries: () => readonly RftRealizationCurve[];
    getEnsembleIdents: () => readonly RegularEnsembleIdent[];
};

export type RftRealizationDataResult = {
    dataAccessor: RftDataAccessorLike | null;
    isFetching: boolean;
    isError: boolean;
    queryResults: KeyedQueryResult<any, any>[];
    warnings: string[];
};

export type RftObservationsResult = {
    observationsData: RftEnsembleObservationsData[];
    isFetching: boolean;
    isError: boolean;
    queryResults: KeyedQueryResult<any, any>[];
};
