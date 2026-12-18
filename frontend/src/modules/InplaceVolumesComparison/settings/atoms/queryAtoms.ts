import type { InplaceVolumesTableDefinition_api } from "@api";
import { getInplaceTableDefinitionsOptions } from "@api";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { PersistableAtomDependenciesState } from "@framework/utils/atomUtils";
import { atomWithQueries, computeQueriesDependenciesState } from "@framework/utils/atomUtils";
import type { KeyedQueryResult } from "@framework/utils/queryUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { makeDistinguishableEnsembleDisplayNameFunc } from "@modules/_shared/ensembleNameUtils";

import { selectedComparisonEnsembleIdentAtom, selectedReferenceEnsembleIdentAtom } from "./persistableFixableAtoms";

export type TableDefinitionsQueryResult = {
    data: { ensembleIdent: RegularEnsembleIdent; tableDefinitions: InplaceVolumesTableDefinition_api[] }[];
    isLoading: boolean;
    /** TODO: Remove when all inplace modules use `queryResults` for error reporting instead of the legacy status writer */
    errors: Error[];
    /**
     * For the settings' computeDependenciesState - unlike isLoading, it isn't "loaded" while a query is disabled or
     * has no result yet, so that nothing settles on the empty definitions of that moment.
     */
    dependenciesState: PersistableAtomDependenciesState;
    /** The query results, for reporting and logging errors */
    queryResults: KeyedQueryResult<InplaceVolumesTableDefinition_api[], Error>[];
};

export const tableDefinitionsQueryAtom = atomWithQueries((get) => {
    const { value: referenceEnsembleIdent, isValidInContext: referenceEnsembleIdentValid } = get(
        selectedReferenceEnsembleIdentAtom,
    );
    const { value: comparisonEnsembleIdent, isValidInContext: comparisonEnsembleIdentValid } = get(
        selectedComparisonEnsembleIdentAtom,
    );
    const makeEnsembleDisplayName = makeDistinguishableEnsembleDisplayNameFunc(get(EnsembleSetAtom));

    // Always exactly these two sources, so fetch each ensemble once even when both sides match.
    const ensembleIdents: RegularEnsembleIdent[] = [];
    const ensembleIdentValidFlags: boolean[] = [];
    if (referenceEnsembleIdent) {
        ensembleIdents.push(referenceEnsembleIdent);
        ensembleIdentValidFlags.push(referenceEnsembleIdentValid);
    }
    if (comparisonEnsembleIdent && !comparisonEnsembleIdent.equals(referenceEnsembleIdent)) {
        ensembleIdents.push(comparisonEnsembleIdent);
        ensembleIdentValidFlags.push(comparisonEnsembleIdentValid);
    }

    const queries = ensembleIdents.map((ensembleIdent, index) => {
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
            enabled: ensembleIdentValidFlags[index],
            meta: {
                label,
            },
        });
    });

    return {
        queries,
        combine: (
            results: KeyedQueryResult<InplaceVolumesTableDefinition_api[], Error>[],
        ): TableDefinitionsQueryResult => ({
            data: results.map((result, index) => ({
                ensembleIdent: ensembleIdents[index],
                tableDefinitions: result.data ?? [],
            })),
            isLoading: results.some((result) => result.isLoading),
            errors: results.map((result) => result.error).filter((error): error is Error => error !== null),
            dependenciesState: computeQueriesDependenciesState(results),
            queryResults: results,
        }),
    };
});
