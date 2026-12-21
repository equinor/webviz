import { atom } from "jotai";

import {
    makeDashboardPersistableFixableAtoms,
    makeDashboardSettingAtoms,
} from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";

import { activeTimestampUtcMsAtom } from "./persistableFixableAtoms";

/**
 * The realization to highlight in the plot: the dashboard setting's realization while that is active,
 * none otherwise - the module has no realization selection of its own. Highlight only: it
 * contributes no options to the dashboard setting (`getConstraints` returns `null`, i.e. no opinion).
 */
export const { valueAtom: highlightedRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    getConstraints: () => null,
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});

/**
 * The timestamp of the time annotation: the dashboard setting's time while that is active, otherwise the
 * module's own (clicked) timestamp. Read-only - the module doesn't contribute time options, as raw time
 * series would flood the dashboard time with every sample date. Persist `activeTimestampUtcMsAtom`.
 */
export const { valueAtom: effectiveTimestampUtcMsAtom, isDashboardControlledAtom: isTimestampDashboardControlledAtom } =
    makeDashboardPersistableFixableAtoms(activeTimestampUtcMsAtom, { definition: TIME_DASHBOARD_SETTING });
