import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import {
    selectedStatisticsAtom,
    showDepthLineAtom,
    showIndividualRealizationsAtom,
    showObservationsAtom,
    showStatisticalFanAtom,
    showStatisticalLinesAtom,
} from "./settings/atoms/baseAtoms";
import { effectiveTimestampUtcMsAtom, highlightedRealizationAtom } from "./settings/atoms/dashboardSettingAtoms";
import { validRealizationNumbersAtom } from "./settings/atoms/derivedAtoms";
import {
    selectedEnsembleIdentsAtom,
    selectedResponseNameAtom,
    selectedWellNameAtom,
} from "./settings/atoms/persistableFixableAtoms";
import type {
    SettingValueWithValidity,
    SettingValueWithValidityAndLoading,
    VisualizationSettings,
} from "./typesAndEnums";

function toSettingValueWithValidity<TValue>(setting: {
    value: TValue;
    isValidInContext: boolean;
}): SettingValueWithValidity<TValue> {
    return { value: setting.value, isValidInContext: setting.isValidInContext };
}

export type SettingsToViewInterface = {
    ensembleIdents: SettingValueWithValidity<RegularEnsembleIdent[]>;
    wellName: SettingValueWithValidity<string | null>;
    responseName: SettingValueWithValidity<string | null>;
    timestamp: SettingValueWithValidityAndLoading<number | null>;
    validRealizationNumbers: number[];
    highlightedRealization: number | null;
    visualizationSettings: VisualizationSettings;
    showDepthLine: boolean;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    ensembleIdents: (get) => toSettingValueWithValidity(get(selectedEnsembleIdentsAtom)),
    wellName: (get) => toSettingValueWithValidity(get(selectedWellNameAtom)),
    responseName: (get) => toSettingValueWithValidity(get(selectedResponseNameAtom)),
    timestamp: (get) => {
        const { value, isValidInContext, isLoading } = get(effectiveTimestampUtcMsAtom);
        return { value, isValidInContext, isLoading };
    },
    validRealizationNumbers: (get) => get(validRealizationNumbersAtom),
    highlightedRealization: (get) => get(highlightedRealizationAtom),
    visualizationSettings: (get) => ({
        showIndividualRealizations: get(showIndividualRealizationsAtom),
        showStatisticalLines: get(showStatisticalLinesAtom),
        showStatisticalFan: get(showStatisticalFanAtom),
        showObservations: get(showObservationsAtom),
        selectedStatistics: get(selectedStatisticsAtom),
    }),
    showDepthLine: (get) => get(showDepthLineAtom),
};
