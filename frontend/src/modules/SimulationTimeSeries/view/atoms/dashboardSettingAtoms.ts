import { atom } from "jotai";

import {
    atomWithDashboardSettingOverride,
    makeDashboardPersistableFixableAtoms,
} from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";

import { activeTimestampUtcMsAtom } from "./persistableFixableAtoms";

/** The realization to highlight: the dashboard setting's realization while it is active, none otherwise. */
export const highlightedRealizationAtom = atomWithDashboardSettingOverride(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});

/**
 * The timestamp of the time annotation: the dashboard setting's time while that is active, otherwise the
 * module's own (clicked) timestamp. Read-only - the module doesn't contribute time options, as raw time
 * series would flood the dashboard time with every sample date. Persist `activeTimestampUtcMsAtom`.
 */
export const { valueAtom: effectiveTimestampUtcMsAtom, isDashboardControlledAtom: isTimestampDashboardControlledAtom } =
    makeDashboardPersistableFixableAtoms(activeTimestampUtcMsAtom, { definition: TIME_DASHBOARD_SETTING });
