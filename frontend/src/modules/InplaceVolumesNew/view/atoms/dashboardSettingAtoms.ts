import { atom } from "jotai";

import { makeDashboardSettingAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";

/**
 * The realization to highlight in the plots: the dashboard setting's realization while that is active,
 * none otherwise - the module has no realization selection of its own. Highlight only: it
 * contributes no options to the dashboard setting (`getConstraints` returns `null`, i.e. no opinion).
 */
export const { valueAtom: dashboardSettingRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    getConstraints: () => null,
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
