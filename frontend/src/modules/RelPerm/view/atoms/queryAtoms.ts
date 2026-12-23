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
import { EnsembleSetAtom, ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam, type KeyedQueryResult } from "@framework/utils/queryUtils";
import { encodeAsUintListStr } from "@lib/utils/queryStringUtils";

import type { RelPermDataAccessorStatus, RelPermEnsembleRealizationData } from "../../typesAndEnums";
import { RelPermDataAccessor } from "../../utils/RelPermDataAccessor";

import {
    curveNamesAtom,
    ensembleIdentsWithTableDefinitionAtom,
    satnumsAtom,
    saturationAxisNameAtom,
    tableNameAtom,
} from "./baseAtoms";

type RelPermApiError = AxiosError;
type RelPermRealizationDataQueryKey = ReturnType<typeof getRelpermRealizationDataQueryKey>;

export const relPermRealizationDataQueriesAtom = atomWithQueries<
    ResultWithWarnings<RelpermRealizationDataResponse_api>,
    RelPermApiError,
    ResultWithWarnings<RelpermRealizationDataResponse_api>,
    RelPermRealizationDataQueryKey,
    RelPermDataAccessorStatus
>(makeRelPermRealizationDataQueryOptions);

function makeRelPermRealizationDataQueryOptions(get: Getter) {
    const { value: ensembleIdents, isValidInContext: ensembleIdentsValid } = get(ensembleIdentsWithTableDefinitionAtom);
    const { value: selectedTableName, isValidInContext: tableNameValid } = get(tableNameAtom);
    const { value: selectedSaturationAxisName, isValidInContext: saturationAxisNameValid } =
        get(saturationAxisNameAtom);
    const { value: selectedCurveNames, isValidInContext: curveNamesValid } = get(curveNamesAtom);
    const { value: selectedSatnums, isValidInContext: satnumsValid } = get(satnumsAtom);
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);
    const ensembleSet = get(EnsembleSetAtom);

    const areSelectionsValid =
        ensembleIdentsValid && tableNameValid && saturationAxisNameValid && curveNamesValid && satnumsValid;

    return {
        queries: ensembleIdents.map(function makeRelPermRealizationDataQuery(ensembleIdent) {
            const validRealizationNumbers = [...validEnsembleRealizationsFunction(ensembleIdent)].sort((a, b) => a - b);
            const realizationsEncodedAsUintListStr = encodeAsUintListStr(validRealizationNumbers);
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

            const ensembleName = ensembleIdent.getEnsembleName();

            return function getRelPermRealizationDataQueryOptions() {
                return {
                    ...options,
                    meta: { label: `relperm realization data for ${ensembleName}` },
                    enabled: Boolean(
                        selectedTableName &&
                        selectedSaturationAxisName &&
                        selectedCurveNames.length > 0 &&
                        selectedSatnums.length > 0 &&
                        validRealizationNumbers.length > 0 &&
                        areSelectionsValid,
                    ),
                };
            };
        }),
        combine: function combineRelPermRealizationDataQueryResults(
            results: KeyedQueryResult<ResultWithWarnings<RelpermRealizationDataResponse_api>, RelPermApiError>[],
        ): RelPermDataAccessorStatus {
            // A disabled query keeps its cached data and error, which may not match the current selections
            // (e.g. relative-permeability curves after switching to capillary pressure)
            if (!areSelectionsValid) {
                return {
                    dataAccessor: null,
                    isFetching: false,
                    isError: false,
                    queryResults: [],
                    warnings: [],
                };
            }

            const ensembleData: RelPermEnsembleRealizationData[] = [];

            results.forEach(function collectEnsembleData(result, index) {
                const data = result.data?.value;
                if (!data) {
                    return;
                }
                ensembleData.push({ ensembleIdent: ensembleIdents[index], data });
            });

            return {
                dataAccessor: ensembleData.length > 0 ? new RelPermDataAccessor(ensembleData) : null,
                isFetching: results.some(function isResultFetching(result) {
                    return result.isFetching;
                }),
                isError: results.some(function isResultError(result) {
                    return result.isError;
                }),
                queryResults: results,
                // Clarify which ensemble and table provides the respective warning
                warnings: results.flatMap((result, index) => {
                    const ensembleIdent = ensembleIdents[index];
                    const ensembleName =
                        ensembleSet.findEnsemble(ensembleIdent)?.getDisplayName() ?? ensembleIdent.toString();
                    return getQueryResultWarnings(result).map(
                        (warning) => `${ensembleName}, table "${selectedTableName}": ${warning}`,
                    );
                }),
            };
        },
    };
}
