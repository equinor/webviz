import { atom } from "jotai";

import { makeDashboardSettingAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { TableType } from "@modules/_shared/InplaceVolumes/types";

import { tableTypeAtom } from "./baseAtoms";
import { isQueryFetchingAtom } from "./derivedAtoms";
import { perRealizationTableDataResultsAtom } from "./queryAtoms";

/**
 * The realization whose rows are highlighted in the per-realization table: the dashboard setting's
 * realization while that is active, none otherwise - the module has no realization selection of its own.
 * Contributes the realizations of the loaded per-realization data to the dashboard setting.
 */
export const { valueAtom: highlightedRealizationAtom } = makeDashboardSettingAtoms(atom<number | null>(null), {
    definition: REALIZATION_DASHBOARD_SETTING,
    // Statistical tables have no realizations, i.e. no opinion rather than "no realizations"
    getConstraints: (get) => {
        if (get(tableTypeAtom) !== TableType.PER_REALIZATION) {
            return null;
        }

        const realizations = new Set<number>();
        for (const tableData of get(perRealizationTableDataResultsAtom).tablesData) {
            for (const perFluidTableData of tableData.data.tableDataPerFluidSelection) {
                for (const selectorColumn of perFluidTableData.selectorColumns) {
                    if (selectorColumn.columnName !== "REAL") {
                        continue;
                    }
                    selectorColumn.uniqueValues.forEach((value) => realizations.add(Number(value)));
                }
            }
        }

        return realizations.size > 0 ? Array.from(realizations).sort((a, b) => a - b) : null;
    },
    isLoading: (get) => get(isQueryFetchingAtom),
    mapDashboardValue: (dashboardRealization) => dashboardRealization,
});
