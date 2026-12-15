import type { AxiosError } from "axios";
import type { Getter } from "jotai";

import {
    getRelpermTableDefinitionOptions,
    type getRelpermTableDefinitionQueryKey,
    getRelpermTableNamesOptions,
    type getRelpermTableNamesQueryKey,
    type HTTPValidationError_api,
    type RelpermTableDefinition_api,
} from "@api";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";

import { selectedEnsembleIdentsAtom, selectedTableNameAtom } from "./persistableFixableAtoms";

type RelPermApiError = AxiosError<HTTPValidationError_api>;
type RelPermTableNamesQueryKey = ReturnType<typeof getRelpermTableNamesQueryKey>;
type RelPermTableDefinitionQueryKey = ReturnType<typeof getRelpermTableDefinitionQueryKey>;

export const relPermTableNamesQueriesAtom = atomWithQueries<
    string[],
    RelPermApiError,
    string[],
    RelPermTableNamesQueryKey
>(makeRelPermTableNamesQueryOptions);

export const relPermTableDefinitionQueriesAtom = atomWithQueries<
    RelpermTableDefinition_api,
    RelPermApiError,
    RelpermTableDefinition_api,
    RelPermTableDefinitionQueryKey
>(makeRelPermTableDefinitionQueryOptions);

function makeRelPermTableNamesQueryOptions(get: Getter) {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(selectedEnsembleIdentsAtom);

    return {
        queries: selectedEnsembleIdents.map(function makeRelPermTableNamesQuery(ensembleIdent) {
            const options = getRelpermTableNamesOptions({
                query: {
                    case_uuid: ensembleIdent.getCaseUuid(),
                    ensemble_name: ensembleIdent.getEnsembleName(),
                    ...makeCacheBustingQueryParam(ensembleIdent),
                },
            });

            const ensembleName = ensembleIdent.getEnsembleName();

            return function getRelPermTableNamesQueryOptions() {
                return {
                    ...options,
                    meta: { label: `relperm table names for ${ensembleName}` },
                    enabled: Boolean(ensembleIdent) && ensembleIdentsValid,
                };
            };
        }),
    };
}

function makeRelPermTableDefinitionQueryOptions(get: Getter) {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(selectedEnsembleIdentsAtom);
    const { value: selectedTableName, isValidInContext: tableNameValid } = get(selectedTableNameAtom);

    return {
        queries: selectedEnsembleIdents.map(function makeRelPermTableDefinitionQuery(ensembleIdent) {
            const options = getRelpermTableDefinitionOptions({
                query: {
                    case_uuid: ensembleIdent.getCaseUuid(),
                    ensemble_name: ensembleIdent.getEnsembleName(),
                    table_name: selectedTableName ?? "",
                    ...makeCacheBustingQueryParam(ensembleIdent),
                },
            });

            const ensembleName = ensembleIdent.getEnsembleName();

            return function getRelPermTableDefinitionQueryOptions() {
                return {
                    ...options,
                    meta: { label: `relperm table definition for ${ensembleName}` },
                    enabled: Boolean(selectedTableName) && ensembleIdentsValid && tableNameValid,
                };
            };
        }),
    };
}
