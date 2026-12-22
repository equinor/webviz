import { atom } from "jotai";

import { atomWithDashboardSettingOverride } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";

/** The realization whose rows are highlighted: the dashboard setting's realization while it is active, none otherwise. */
export const highlightedRealizationAtom = atomWithDashboardSettingOverride(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
