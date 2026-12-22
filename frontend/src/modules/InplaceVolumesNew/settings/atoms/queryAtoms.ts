import type { InplaceVolumesTableDefinition_api } from "@api";
import { getInplaceTableDefinitionsOptions } from "@api";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { PersistableAtomDependenciesState } from "@framework/utils/atomUtils";
import { atomWithQueries, computeQueriesDependenciesState } from "@framework/utils/atomUtils";
import { expandToRegularEnsembleIdents } from "@framework/utils/ensembleIdentUtils";
import { makeCacheBustingQueryParam, type KeyedQueryResult } from "@framework/utils/queryUtils";

import { selectedEnsembleIdentsAtom } from "./persistableFixableAtoms";

export type TableDefinitionsQueryResult = {
    data: {
        ensembleIdent: RegularEnsembleIdent;
        tableDefinitions: InplaceVolumesTableDefinition_api[];
    }[];
    isLoading: boolean;
    queryResults: KeyedQueryResult[];
    /**
     * For the settings' computeDependenciesState - unlike isLoading, it isn't "loaded" while a query is disabled or
     * has no result yet, so that nothing settles on the empty definitions of that moment.
     */
    dependenciesState: PersistableAtomDependenciesState;
};

export const tableDefinitionsQueryAtom = atomWithQueries((get) => {
    const { value: selectedEnsembleIdents, isValidInContext: ensembleIdentsValid } = get(selectedEnsembleIdentsAtom);

    const regularEnsembleIdents = expandToRegularEnsembleIdents(selectedEnsembleIdents);

    const queries = regularEnsembleIdents.map((ensembleIdent) => {
        const options = getInplaceTableDefinitionsOptions({
            query: {
                case_uuid: ensembleIdent.getCaseUuid(),
                ensemble_name: ensembleIdent.getEnsembleName(),
                ...makeCacheBustingQueryParam(ensembleIdent),
            },
        });
        const ensembleName = ensembleIdent.getEnsembleName();
        return () => ({
            ...options,
            meta: { label: `inplace volumes table definitions for ${ensembleName}` },
            enabled: ensembleIdentsValid,
        });
    });

    return {
        queries,
        combine: (
            results: KeyedQueryResult<InplaceVolumesTableDefinition_api[], Error>[],
        ): TableDefinitionsQueryResult => {
            const tableDefinitionsPerEnsembleIdent: TableDefinitionsQueryResult["data"] = results.map(
                (result, index) => ({
                    ensembleIdent: regularEnsembleIdents[index],
                    tableDefinitions: result.data ?? [],
                }),
            );
            return {
                data: tableDefinitionsPerEnsembleIdent,
                isLoading: results.some((result) => result.isLoading),
                queryResults: results,
                // Without valid ensembles there are no queries, which would otherwise count as "loaded"
                dependenciesState:
                    ensembleIdentsValid && regularEnsembleIdents.length > 0
                        ? computeQueriesDependenciesState(results)
                        : "blocked",
            };
        },
    };
});
