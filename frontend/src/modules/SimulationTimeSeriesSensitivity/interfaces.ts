import type { Frequency_api } from "@api";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import {
    resamplingFrequencyAtom,
    showHistoricalAtom,
    showRealizationsAtom,
    showStatisticsAtom,
    showTimestampMarkerAtom,
} from "./settings/atoms/baseAtoms";
import { vectorSpecificationAtom } from "./settings/atoms/derivedAtoms";
import { selectedSensitivityNamesAtom } from "./settings/atoms/persistableFixableAtoms";
import type { VectorSpec } from "./typesAndEnums";
import { effectiveTimestampUtcMsAtom, isTimestampDashboardControlledAtom } from "./view/atoms/dashboardSettingAtoms";

export type SettingsToViewInterface = {
    vectorSpecification: VectorSpec | null;
    resamplingFrequency: Frequency_api | null;
    selectedSensitivityNames: string[];
    showStatistics: boolean;
    showRealizations: boolean;
    showHistorical: boolean;
    showTimestampMarker: boolean;
};

export type ViewToSettingsInterface = {
    effectiveTimestampUtcMs: {
        value: number | null;
        isValidInContext: boolean;
        isDashboardControlled: boolean;
    };
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
    viewToSettings: ViewToSettingsInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    vectorSpecification: (get) => {
        return get(vectorSpecificationAtom);
    },
    resamplingFrequency: (get) => {
        return get(resamplingFrequencyAtom);
    },
    selectedSensitivityNames: (get) => {
        return get(selectedSensitivityNamesAtom).value ?? [];
    },
    showStatistics: (get) => {
        return get(showStatisticsAtom);
    },
    showRealizations: (get) => {
        return get(showRealizationsAtom);
    },
    showHistorical: (get) => {
        return get(showHistoricalAtom);
    },
    showTimestampMarker: (get) => {
        return get(showTimestampMarkerAtom);
    },
};

export const viewToSettingsInterfaceInitialization: InterfaceInitialization<ViewToSettingsInterface> = {
    effectiveTimestampUtcMs: (get) => {
        const effectiveTimestamp = get(effectiveTimestampUtcMsAtom);
        return {
            value: effectiveTimestamp.value,
            isValidInContext: effectiveTimestamp.isValidInContext,
            isDashboardControlled: get(isTimestampDashboardControlledAtom),
        };
    },
};
