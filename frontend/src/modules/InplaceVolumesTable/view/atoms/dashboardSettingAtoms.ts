import { atom } from "jotai";

import { makeDashboardSettingAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";

/**
 * The realization whose rows are highlighted in the per-realization table: the dashboard setting's
 * realization while that is active, none otherwise - the module has no realization selection of its own.
 * Highlight only: it contributes no options to the dashboard setting.
 */
export const { valueAtom: highlightedRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    // No opinion: the module contributes no options, it only highlights
    getConstraints: () => null,
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
