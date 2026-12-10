import type { UseQueryResult } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import type { Getter } from "jotai";

import {
    getQueryResultWarnings,
    getRelpermRealizationData,
    getRelpermRealizationDataOptions,
    withWarnings,
    type getRelpermRealizationDataQueryKey,
    type RelpermRealizationDataResponse_api,
    type ResultWithWarnings,
} from "@api";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { encodeAsUintListStr } from "@lib/utils/queryStringUtils";

import type { RelPermDataAccessorStatus, RelPermEnsembleRealizationData } from "../../typesAndEnums";
import { RelPermDataAccessor } from "../../utils/RelPermDataAccessor";

import {
    curveNamesAtom,
    ensembleIdentsAtom,
    satnumsAtom,
    saturationAxisNameAtom,
    tableDefinitionRealizationsAtom,
    tableNameAtom,
    validRealizationNumbersAtom,
} from "./baseAtoms";

type RelPermApiError = AxiosError;
type RelPermRealizationDataQueryKey = ReturnType<typeof getRelpermRealizationDataQueryKey>;
type RelPermRealizationDataQueryContext = {
    ensembleIdent: RegularEnsembleIdent;
    filteredRealizations: number[];
    tableDefinitionIsLoaded: boolean;
};

export const relPermRealizationDataQueriesAtom = atomWithQueries<
    ResultWithWarnings<RelpermRealizationDataResponse_api>,
    RelPermApiError,
    ResultWithWarnings<RelpermRealizationDataResponse_api>,
    RelPermRealizationDataQueryKey,
    RelPermDataAccessorStatus
>(makeRelPermRealizationDataQueryOptions);

function makeRelPermRealizationDataQueryOptions(get: Getter) {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(ensembleIdentsAtom);
    const { value: selectedTableName, isValidInContext: tableNameValid } = get(tableNameAtom);
    const { value: selectedSaturationAxisName, isValidInContext: saturationAxisNameValid } =
        get(saturationAxisNameAtom);
    const { value: selectedCurveNames, isValidInContext: curveNamesValid } = get(curveNamesAtom);
    const { value: selectedSatnums, isValidInContext: satnumsValid } = get(satnumsAtom);
    const validRealizationNumbers = get(validRealizationNumbersAtom);
    const tableDefinitionRealizations = get(tableDefinitionRealizationsAtom);

    function makeQueryContext(ensembleIdent: RegularEnsembleIdent, index: number): RelPermRealizationDataQueryContext {
        const tableRealizations = tableDefinitionRealizations[index] ?? [];
        const filteredRealizations = filterRealizationsByTable(validRealizationNumbers, tableRealizations);

        return {
            ensembleIdent,
            filteredRealizations,
            tableDefinitionIsLoaded: tableDefinitionRealizations[index] != null,
        };
    }

    const areSelectionsValid =
        ensembleIdentsValid && tableNameValid && saturationAxisNameValid && curveNamesValid && satnumsValid;

    const queryContexts = selectedEnsembleIdents.map(makeQueryContext);

    return {
        queries: queryContexts.map(function makeRelPermRealizationDataQuery({
            ensembleIdent,
            filteredRealizations,
            tableDefinitionIsLoaded,
        }) {
            const realizationsEncodedAsUintListStr = encodeAsUintListStr(filteredRealizations);
            const options = withWarnings(
                getRelpermRealizationDataOptions({
                    query: {
                        case_uuid: ensembleIdent.getCaseUuid(),
                        ensemble_name: ensembleIdent.getEnsembleName(),
                        table_name: selectedTableName ?? "",
                        saturation_axis_name: selectedSaturationAxisName ?? "",
                        curve_names: selectedCurveNames,
                        satnums: selectedSatnums,
                        realizations_encoded_as_uint_list_str: realizationsEncodedAsUintListStr,
                        ...makeCacheBustingQueryParam(ensembleIdent),
                    },
                }),
                getRelpermRealizationData,
            );

            return function getRelPermRealizationDataQueryOptions() {
                return {
                    ...options,
                    enabled: Boolean(
                        selectedTableName &&
                        selectedSaturationAxisName &&
                        selectedCurveNames.length > 0 &&
                        selectedSatnums.length > 0 &&
                        tableDefinitionIsLoaded &&
                        filteredRealizations.length > 0 &&
                        areSelectionsValid,
                    ),
                };
            };
        }),
        combine: function combineRelPermRealizationDataQueryResults(
            results: UseQueryResult<ResultWithWarnings<RelpermRealizationDataResponse_api>, RelPermApiError>[],
        ): RelPermDataAccessorStatus {
            // A disabled query keeps its cached data and error, which may not match the current selections
            // (e.g. relative-permeability curves after switching to capillary pressure)
            if (!areSelectionsValid) {
                return {
                    dataAccessor: null,
                    isFetching: false,
                    isError: false,
                    errors: [],
                    warnings: [],
                };
            }

            const ensembleData: RelPermEnsembleRealizationData[] = [];

            results.forEach(function collectEnsembleData(result, index) {
                const data = result.data?.value;
                if (!data) {
                    return;
                }
                ensembleData.push({ ensembleIdent: queryContexts[index].ensembleIdent, data });
            });

            return {
                dataAccessor: ensembleData.length > 0 ? new RelPermDataAccessor(ensembleData) : null,
                isFetching: results.some(function isResultFetching(result) {
                    return result.isFetching;
                }),
                isError: results.some(function isResultError(result) {
                    return result.isError;
                }),
                errors: results
                    .map(function getResultError(result) {
                        return result.error;
                    })
                    .filter(function isNonNullError(error) {
                        return error !== null;
                    }) as Error[],
                warnings: results.flatMap(getQueryResultWarnings),
            };
        },
    };
}

function filterRealizationsByTable(validRealizationNumbers: number[], tableRealizations: number[]): number[] {
    const tableRealizationSet = new Set(tableRealizations);
    return validRealizationNumbers.filter(function isRealizationInTable(realization) {
        return tableRealizationSet.has(realization);
    });
}
