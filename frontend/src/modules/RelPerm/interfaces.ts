import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import { selectedCurveTypeAtom } from "./settings/atoms/baseAtoms";
import { highlightedRealizationAtom } from "./settings/atoms/dashboardSettingAtoms";
import {
    tableDefinitionRealizationsAtom,
    validRealizationNumbersAtom,
    visualizationSettingsAtom,
} from "./settings/atoms/derivedAtoms";
import {
    selectedCurveNamesAtom,
    selectedEnsembleIdentsAtom,
    selectedSaturationAxisNameAtom,
    selectedSatnumsAtom,
    selectedTableNameAtom,
} from "./settings/atoms/persistableFixableAtoms";
import type { CurveType, SettingValueWithValidity, VisualizationSettings } from "./typesAndEnums";

function toSettingValueWithValidity<TValue>(setting: {
    value: TValue;
    isValidInContext: boolean;
}): SettingValueWithValidity<TValue> {
    return { value: setting.value, isValidInContext: setting.isValidInContext };
}

export type SettingsToViewInterface = {
    ensembleIdents: SettingValueWithValidity<RegularEnsembleIdent[]>;
    tableName: SettingValueWithValidity<string | null>;
    saturationAxisName: SettingValueWithValidity<string | null>;
    curveNames: SettingValueWithValidity<string[]>;
    satnums: SettingValueWithValidity<number[]>;
    curveType: CurveType;
    visualizationSettings: VisualizationSettings;
    validRealizationNumbers: number[];
    tableDefinitionRealizations: (number[] | null)[];
    highlightedRealization: number | null;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    ensembleIdents: (get) => toSettingValueWithValidity(get(selectedEnsembleIdentsAtom)),
    tableName: (get) => toSettingValueWithValidity(get(selectedTableNameAtom)),
    saturationAxisName: (get) => toSettingValueWithValidity(get(selectedSaturationAxisNameAtom)),
    curveNames: (get) => toSettingValueWithValidity(get(selectedCurveNamesAtom)),
    satnums: (get) => toSettingValueWithValidity(get(selectedSatnumsAtom)),
    curveType: (get) => get(selectedCurveTypeAtom),
    visualizationSettings: (get) => get(visualizationSettingsAtom),
    validRealizationNumbers: (get) => get(validRealizationNumbersAtom),
    tableDefinitionRealizations: (get) => get(tableDefinitionRealizationsAtom),
    highlightedRealization: (get) => get(highlightedRealizationAtom),
};
