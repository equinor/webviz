import { atom } from "jotai";

import { atomWithDashboardSettingOverride } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";
import { GroupBy, type PvtDataAccessorWithStatus } from "@modules/Pvt/typesAndEnums";

import { PvtDataAccessor } from "../../utils/PvtDataAccessor";
import { computeRealizationsIntersection } from "../../utils/realizationsIntersection";

import { selectedGroupByAtom } from "./baseAtoms";
import { selectedEnsembleIdentsAtom } from "./persistableFixableAtoms";
import { pvtDataQueriesAtom } from "./queryAtoms";

export const availableRealizationNumbersAtom = atom((get) => {
    const selectedEnsembleIdents = get(selectedEnsembleIdentsAtom).value;
    const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

    return computeRealizationsIntersection(selectedEnsembleIdents, validEnsembleRealizationsFunction);
});

export const pvtDataAccessorWithStatusAtom = atom<PvtDataAccessorWithStatus>((get) => {
    const pvtDataQueries = get(pvtDataQueriesAtom);

    const pvtDataAccessor =
        pvtDataQueries.tableCollections.length > 0 ? new PvtDataAccessor(pvtDataQueries.tableCollections) : null;

    return {
        pvtDataAccessor: pvtDataAccessor,
        isFetching: pvtDataQueries.isFetching,
        allQueriesFailed: pvtDataQueries.allQueriesFailed,
    };
});

/**
 * The realization to highlight in the plot: the dashboard setting's realization while grouping by ensemble (where
 * multiple realizations are shown), none otherwise. Only follows the dashboard value - the module doesn't contribute
 * realization options while multiple realizations are selected.
 */
export const highlightedRealizationAtom = atomWithDashboardSettingOverride(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    mapDashboardValue: (dashboardRealization, get) =>
        get(selectedGroupByAtom) === GroupBy.ENSEMBLE ? dashboardRealization : null,
});
