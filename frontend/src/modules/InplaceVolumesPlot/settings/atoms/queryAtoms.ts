import type { InplaceVolumesTableDefinition_api } from "@api";
import { getInplaceTableDefinitionsOptions } from "@api";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { PersistableAtomDependenciesState } from "@framework/utils/atomUtils";
import { atomWithQueries, computeQueriesDependenciesState } from "@framework/utils/atomUtils";
import type { KeyedQueryResult } from "@framework/utils/queryUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { makeDistinguishableEnsembleDisplayNameFunc } from "@modules/_shared/ensembleNameUtils";

import { selectedEnsembleIdentsAtom } from "./persistableFixableAtoms";

export type TableDefinitionsQueryResult = {
    data: {
        ensembleIdent: RegularEnsembleIdent;
        tableDefinitions: InplaceVolumesTableDefinition_api[];
    }[];
    isLoading: boolean;
    /** TODO: Remove when all inplace modules use `queryResults` for error reporting instead of the legacy status writer */
    errors: Error[];
    /**
     * For the settings' computeDependenciesState - unlike isLoading, it isn't "loaded" while a query is disabled or
     * has no result yet, so that nothing settles on the empty definitions of that moment.
     */
    dependenciesState: PersistableAtomDependenciesState;
    queryResults: KeyedQueryResult<InplaceVolumesTableDefinition_api[], Error>[];
};

export const tableDefinitionsQueryAtom = atomWithQueries((get) => {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(selectedEnsembleIdentsAtom);
    const makeEnsembleDisplayName = makeDistinguishableEnsembleDisplayNameFunc(get(EnsembleSetAtom));

    const queries = selectedEnsembleIdents.map((ensembleIdent) => {
        const label = `table definitions for ${makeEnsembleDisplayName(ensembleIdent)}`;
        const options = getInplaceTableDefinitionsOptions({
            query: {
                case_uuid: ensembleIdent.getCaseUuid(),
                ensemble_name: ensembleIdent.getEnsembleName(),
                ...makeCacheBustingQueryParam(ensembleIdent),
            },
        });
        return () => ({
            ...options,
            enabled: ensembleIdentsValid,
            meta: {
                label,
            },
        });
    });

    return {
        queries,
        combine: (
            results: KeyedQueryResult<InplaceVolumesTableDefinition_api[], Error>[],
        ): TableDefinitionsQueryResult => {
            const tableDefinitionsPerEnsembleIdent: TableDefinitionsQueryResult["data"] = results.map(
                (result, index) => ({
                    ensembleIdent: selectedEnsembleIdents[index],
                    tableDefinitions: result.data ?? [],
                }),
            );
            return {
                data: tableDefinitionsPerEnsembleIdent,
                isLoading: results.some((result) => result.isLoading),
                errors: results.filter((result) => result.isError).map((result) => result.error!),
                dependenciesState: computeQueriesDependenciesState(results),
                queryResults: results,
            };
        },
    };
});
