import { atom } from "jotai";

import { makeDashboardSettingAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";

import { validRealizationNumbersAtom } from "./baseAtoms";

/**
 * The realization to highlight in the plot: the dashboard setting's realization while that is active,
 * none otherwise - the module has no realization selection of its own. Contributes the valid realizations
 * of the selected ensembles to the dashboard setting.
 */
export const { valueAtom: highlightedRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    // No valid realizations means no opinion, rather than "no realizations"
    getConstraints: (get) => {
        const realizations = get(validRealizationNumbersAtom);
        return realizations && realizations.length > 0 ? realizations : null;
    },
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
