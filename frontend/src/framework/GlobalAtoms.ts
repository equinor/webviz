import { atom } from "jotai";
import { isEqual } from "lodash-es";

import { EnsembleSet } from "@framework/EnsembleSet";

import type { DeltaEnsembleIdent } from "./DeltaEnsembleIdent";
import type { ModuleInstanceLog } from "./ModuleInstanceLog";
import type { RealizationFilterSet } from "./RealizationFilterSet";
import type { RegularEnsembleIdent } from "./RegularEnsembleIdent";
import { atomWithCompare } from "./utils/atomUtils";
import type { EnsembleRealizationFilterFunction } from "./WorkbenchSession";

/** A module's instance-id. Available in the jotai-store of each module, otherwise null */
// ? Should this one be moved to `AtomStoreMaster.ts`?
export const CurrentModuleInstanceIdAtom = atom<string | null>(null);

/** The log of a module instance, e.g. for `withRequestLogging()` in query atoms. Available in the jotai-store of each module, otherwise null */
export const CurrentModuleLoggerAtom = atom<ModuleInstanceLog | null>(null);

export const EnsembleSetAtom = atomWithCompare<EnsembleSet>(new EnsembleSet([]), isEqual);

/**
 * Get the valid ensemble realizations function that filters out invalid realizations based on the current realization filter set.
 *
 * If realization filter set is not defined, the atom will return null
 */
export const EnsembleRealizationFilterFunctionAtom = atom<EnsembleRealizationFilterFunction | null>((get) => {
    const realizationFilterSet = get(RealizationFilterSetAtom)?.filterSet;

    if (!realizationFilterSet) {
        return null;
    }

    return (ensembleIdent: RegularEnsembleIdent | DeltaEnsembleIdent) => {
        // The ensembleIdent may be stale (e.g. a not-yet-fixed-up persisted selection referring to an
        // ensemble that was removed from the ensemble set), in which case no filter exists for it.
        if (!realizationFilterSet.hasRealizationFilterForEnsembleIdent(ensembleIdent)) {
            return [];
        }

        return realizationFilterSet.getRealizationFilterForEnsembleIdent(ensembleIdent).getFilteredRealizations();
    };
});

/**
 * Get the valid ensemble realizations function that filters out invalid realizations based on the current realization filter set.
 *
 * If no realization filter set is defined, the atom will return a function that returns all realizations for the given ensemble ident.
 */
export const ValidEnsembleRealizationsFunctionAtom = atom((get) => {
    const ensembleSet = get(EnsembleSetAtom);
    let validEnsembleRealizationsFunction = get(EnsembleRealizationFilterFunctionAtom);

    if (validEnsembleRealizationsFunction === null) {
        validEnsembleRealizationsFunction = (ensembleIdent: RegularEnsembleIdent | DeltaEnsembleIdent) => {
            return ensembleSet.findEnsemble(ensembleIdent)?.getRealizations() ?? [];
        };
    }

    return validEnsembleRealizationsFunction;
});

// RealizationFilterSetAtom needs to be packed into an object such that we can shallow-compare it with its previous value
// as the class instance of RealizationFilterSet will never change in the lifetime of the application.
export const RealizationFilterSetAtom = atom<{
    filterSet: RealizationFilterSet;
} | null>(null);
