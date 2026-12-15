import { type PvtData_api, getPvtTableDataOptions } from "@api";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam, type KeyedQueryResult } from "@framework/utils/queryUtils";

import type { CombinedPvtDataResult } from "../../typesAndEnums";

import { effectiveRealizationNumbersAtom, selectedEnsembleIdentsAtom } from "./persistableFixableAtoms";

export const pvtDataQueriesAtom = atomWithQueries((get) => {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(selectedEnsembleIdentsAtom);
    const { value: effectiveRealizations, isValidInContext: realizationsValid } = get(effectiveRealizationNumbersAtom);
    const ensembleSet = get(EnsembleSetAtom);

    const ensembleIdentsAndRealizations: { ensembleIdent: RegularEnsembleIdent; realization: number }[] = [];
    for (const ensembleIdent of selectedEnsembleIdents) {
        for (const realization of effectiveRealizations) {
            ensembleIdentsAndRealizations.push({ ensembleIdent, realization });
        }
    }

    const queries = ensembleIdentsAndRealizations
        .map((el) => {
            const options = getPvtTableDataOptions({
                query: {
                    case_uuid: el.ensembleIdent.getCaseUuid(),
                    ensemble_name: el.ensembleIdent.getEnsembleName(),
                    realization: el.realization,
                    ...makeCacheBustingQueryParam(el.ensembleIdent),
                },
            });
            const ensembleName =
                ensembleSet.findEnsemble(el.ensembleIdent)?.getDisplayName() ?? el.ensembleIdent.toString();
            return () => ({
                ...options,
                meta: { label: `PVT data for ${ensembleName}, realization ${el.realization}` },
                enabled:
                    Boolean(el.ensembleIdent && el.realization !== null) && ensembleIdentsValid && realizationsValid,
            });
        })
        .flat();

    function combine(results: KeyedQueryResult<PvtData_api[], Error>[]): CombinedPvtDataResult {
        // A disabled query keeps its cached data and error, which must not be exposed for an invalid
        // selection (e.g. a realization excluded by the realization filter)
        if (!ensembleIdentsValid || !realizationsValid) {
            return { tableCollections: [], queryResults: [], isFetching: false, allQueriesFailed: false };
        }

        return {
            tableCollections: ensembleIdentsAndRealizations.map((el, idx) => {
                return {
                    ensembleIdent: el.ensembleIdent,
                    realization: el.realization,
                    tables: results[idx]?.data ?? [],
                };
            }),
            queryResults: results,
            isFetching: results.some((result) => result.isFetching),
            // Without any queries (e.g. all realizations filtered out), nothing has failed
            allQueriesFailed: results.length > 0 && results.every((result) => result.isError),
        };
    }

    return {
        queries,
        combine,
    };
});
