import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import { selectedCurveTypeAtom } from "./settings/atoms/baseAtoms";
import { ensembleIdentsWithTableDefinitionAtom, visualizationSettingsAtom } from "./settings/atoms/derivedAtoms";
import {
    selectedCurveNamesAtom,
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
    tableName: SettingValueWithValidity<string | null>;
    saturationAxisName: SettingValueWithValidity<string | null>;
    curveNames: SettingValueWithValidity<string[]>;
    satnums: SettingValueWithValidity<number[]>;
    curveType: CurveType;
    visualizationSettings: VisualizationSettings;
    ensembleIdentsWithTableDefinition: SettingValueWithValidity<RegularEnsembleIdent[]>;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    tableName: (get) => toSettingValueWithValidity(get(selectedTableNameAtom)),
    saturationAxisName: (get) => toSettingValueWithValidity(get(selectedSaturationAxisNameAtom)),
    curveNames: (get) => toSettingValueWithValidity(get(selectedCurveNamesAtom)),
    satnums: (get) => toSettingValueWithValidity(get(selectedSatnumsAtom)),
    curveType: (get) => get(selectedCurveTypeAtom),
    visualizationSettings: (get) => get(visualizationSettingsAtom),
    ensembleIdentsWithTableDefinition: (get) => get(ensembleIdentsWithTableDefinitionAtom),
};
