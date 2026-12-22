import { atom } from "jotai";

import {
    Frequency_api,
    getHistoricalVectorDataOptions,
    getRealizationsVectorData,
    getRealizationsVectorDataOptions,
    getStatisticalVectorDataPerSensitivity,
    getStatisticalVectorDataPerSensitivityOptions,
    getQueryResultWarnings,
    withWarnings,
} from "@api";
import type { EnsembleSet } from "@framework/EnsembleSet";
import { EnsembleSetAtom, ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";
import { atomWithQuery } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { encodeAsUintListStr } from "@lib/utils/queryStringUtils";
import type { VectorSpec } from "@modules/SimulationTimeSeriesSensitivity/typesAndEnums";
import {
    resamplingFrequencyAtom,
    showHistoricalAtom,
    showStatisticsAtom,
    vectorSpecificationAtom,
} from "@modules/SimulationTimeSeriesSensitivity/view/atoms/baseAtoms";

function vectorLabel(vectorSpecification: VectorSpec | null, ensembleSet: EnsembleSet): string {
    if (!vectorSpecification) {
        return "unknown vector";
    }
    const ensembleName =
        ensembleSet.findEnsemble(vectorSpecification.ensembleIdent)?.getDisplayName() ??
        vectorSpecification.ensembleIdent.toString();
    return `${vectorSpecification.vectorName} for ${ensembleName}`;
}

export const vectorDataQueryAtom = atomWithQuery((get) => {
    const vectorSpecification = get(vectorSpecificationAtom);
    const ensembleSet = get(EnsembleSetAtom);
    const resampleFrequency = get(resamplingFrequencyAtom);
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

    const realizations = vectorSpecification
        ? validEnsembleRealizationsFunction(vectorSpecification?.ensembleIdent)
        : null;
    const realizationsEncodedAsUintListStr = realizations ? encodeAsUintListStr(realizations) : null;

    const queryOptions = withWarnings(
        getRealizationsVectorDataOptions({
            query: {
                case_uuid: vectorSpecification?.ensembleIdent.getCaseUuid() ?? "",
                ensemble_name: vectorSpecification?.ensembleIdent.getEnsembleName() ?? "",
                vector_name: vectorSpecification?.vectorName ?? "",
                resampling_frequency: resampleFrequency,
                realizations_encoded_as_uint_list_str: realizationsEncodedAsUintListStr,
                ...makeCacheBustingQueryParam(vectorSpecification?.ensembleIdent ?? null),
            },
        }),
        getRealizationsVectorData,
    );
    return {
        ...queryOptions,
        meta: { label: `realization data of ${vectorLabel(vectorSpecification, ensembleSet)}` },
        enabled: !!vectorSpecification,
    };
});

export const statisticalVectorSensitivityDataQueryAtom = atomWithQuery((get) => {
    const vectorSpecification = get(vectorSpecificationAtom);
    const ensembleSet = get(EnsembleSetAtom);
    const resampleFrequency = get(resamplingFrequencyAtom);
    const showStatistics = get(showStatisticsAtom);
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

    const fallbackStatisticsResampleFrequency = resampleFrequency ?? Frequency_api.MONTHLY;

    const realizations = vectorSpecification
        ? validEnsembleRealizationsFunction(vectorSpecification?.ensembleIdent)
        : null;
    const realizationsEncodedAsUintListStr = realizations ? encodeAsUintListStr(realizations) : null;

    const queryOptions = withWarnings(
        getStatisticalVectorDataPerSensitivityOptions({
            query: {
                case_uuid: vectorSpecification?.ensembleIdent.getCaseUuid() ?? "",
                ensemble_name: vectorSpecification?.ensembleIdent.getEnsembleName() ?? "",
                vector_name: vectorSpecification?.vectorName ?? "",
                resampling_frequency: fallbackStatisticsResampleFrequency,
                statistic_functions: undefined,
                realizations_encoded_as_uint_list_str: realizationsEncodedAsUintListStr,
                ...makeCacheBustingQueryParam(vectorSpecification?.ensembleIdent ?? null),
            },
        }),
        getStatisticalVectorDataPerSensitivity,
    );
    return {
        ...queryOptions,
        meta: { label: `statistics of ${vectorLabel(vectorSpecification, ensembleSet)}` },
        enabled: !!(showStatistics && vectorSpecification),
    };
});

// A disabled query keeps its cached data, so warnings must only be collected from enabled queries
export const vectorDataWarningsAtom = atom((get) => {
    const vectorDataQuery = get(vectorDataQueryAtom);
    const statisticsQuery = get(statisticalVectorSensitivityDataQueryAtom);

    const warnings: string[] = [];
    if (vectorDataQuery.isEnabled) {
        warnings.push(...getQueryResultWarnings(vectorDataQuery));
    }
    if (statisticsQuery.isEnabled) {
        warnings.push(...getQueryResultWarnings(statisticsQuery));
    }

    return warnings;
});

export const historicalVectorDataQueryAtom = atomWithQuery((get) => {
    const vectorSpecification = get(vectorSpecificationAtom);
    const ensembleSet = get(EnsembleSetAtom);
    const showHistorical = get(showHistoricalAtom);
    const resampleFrequency = get(resamplingFrequencyAtom);

    const queryOptions = getHistoricalVectorDataOptions({
        query: {
            case_uuid: vectorSpecification?.ensembleIdent.getCaseUuid() ?? "",
            ensemble_name: vectorSpecification?.ensembleIdent.getEnsembleName() ?? "",
            non_historical_vector_name: vectorSpecification?.vectorName ?? "",
            resampling_frequency: resampleFrequency,
            ...makeCacheBustingQueryParam(vectorSpecification?.ensembleIdent ?? null),
        },
    });

    return {
        ...queryOptions,
        meta: { label: `historical data of ${vectorLabel(vectorSpecification, ensembleSet)}` },
        enabled: !!(showHistorical && vectorSpecification),
    };
});
