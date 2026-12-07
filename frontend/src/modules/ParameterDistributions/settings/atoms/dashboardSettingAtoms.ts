import { atom } from "jotai";

import { makeDashboardSettingAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { ValidEnsembleRealizationsFunctionAtom } from "@framework/GlobalAtoms";

import { EnsembleMode } from "../../typesAndEnums";

import { selectedEnsembleModeAtom } from "./baseAtoms";
import {
    selectedEnsembleIdentsAtom,
    selectedPosteriorEnsembleIdentAtom,
    selectedPriorEnsembleIdentAtom,
} from "./persistableFixableAtoms";

/**
 * The realization to highlight in the plots: the dashboard setting's realization while that is active,
 * none otherwise - the module has no realization selection of its own. Contributes the valid realizations
 * of the plotted ensembles to the dashboard setting.
 */
export const { valueAtom: highlightedRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    getConstraints: (get) => {
        const plottedEnsembleIdents =
            get(selectedEnsembleModeAtom) === EnsembleMode.PRIOR_POSTERIOR
                ? [get(selectedPriorEnsembleIdentAtom).value, get(selectedPosteriorEnsembleIdentAtom).value]
                : get(selectedEnsembleIdentsAtom).value;
        const validEnsembleRealizationsFunction = get(ValidEnsembleRealizationsFunctionAtom);

        const realizations = new Set<number>();
        for (const ensembleIdent of plottedEnsembleIdents) {
            if (!ensembleIdent) continue;
            for (const realization of validEnsembleRealizationsFunction(ensembleIdent)) {
                realizations.add(realization);
            }
        }

        // No plotted realizations means no opinion, rather than "no realizations"
        return realizations.size > 0 ? Array.from(realizations).sort((a, b) => a - b) : null;
    },
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
