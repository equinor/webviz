import type { InplaceVolumesStatistic_api } from "@api";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";
import type { SensitivitySelection } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import type { TableType } from "@modules/_shared/InplaceVolumes/types";

import {
    selectedStatisticOptionsAtom,
    selectedStatisticsLayoutAtom,
    selectedTableTypeAtom,
} from "./settings/atoms/baseAtoms";
import {
    areSelectedTablesComparableAtom,
    areTableDefinitionSelectionsValidAtom,
    areTableNamesAvailableAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
    offeredSelectedIndicesWithValuesAtom,
    sensitivitySelectionAtom,
} from "./settings/atoms/derivedAtoms";
import {
    selectedGroupByIndicesAtom,
    selectedEnsembleIdentsAtom,
    selectedResultNamesAtom,
    selectedTableNamesAtom,
} from "./settings/atoms/persistableFixableAtoms";
import type { InplaceVolumesFilterSelections, StatisticsLayout } from "./types";

export type SettingsToViewInterface = {
    filter: InplaceVolumesFilterSelections;
    resultNames: string[];
    groupByIndices: string[];
    tableType: TableType;
    statisticOptions: InplaceVolumesStatistic_api[];
    statisticsLayout: StatisticsLayout;
    areTableDefinitionSelectionsValid: boolean;
    areTableNamesAvailable: boolean;
    sensitivitySelection: SensitivitySelection | null;
    isSensitivityEnsembleSelectionBlocked: boolean;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    filter: (get) => {
        return {
            ensembleIdents: get(selectedEnsembleIdentsAtom).value,
            tableNames: get(selectedTableNamesAtom).value,
            // Entries for columns that are not offered must not be queried for
            indicesWithValues: get(offeredSelectedIndicesWithValuesAtom),
            areSelectedTablesComparable: get(areSelectedTablesComparableAtom),
        };
    },
    resultNames: (get) => get(selectedResultNamesAtom).value,
    groupByIndices: (get) => get(selectedGroupByIndicesAtom).value,
    tableType: (get) => get(selectedTableTypeAtom),
    statisticOptions: (get) => get(selectedStatisticOptionsAtom),
    statisticsLayout: (get) => get(selectedStatisticsLayoutAtom),
    areTableDefinitionSelectionsValid: (get) => get(areTableDefinitionSelectionsValidAtom),
    areTableNamesAvailable: (get) => get(areTableNamesAvailableAtom),
    sensitivitySelection: (get) => get(sensitivitySelectionAtom),
    isSensitivityEnsembleSelectionBlocked: (get) => get(isSensitivityEnsembleSelectionBlockedAtom),
};
