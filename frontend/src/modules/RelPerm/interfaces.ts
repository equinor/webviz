import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import { selectedCurveTypeAtom } from "./settings/atoms/baseAtoms";
import { highlightedRealizationAtom } from "./settings/atoms/dashboardSettingAtoms";
import {
    isRealizationDataQueryEnabledAtom,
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
import type { CurveType, VisualizationSettings } from "./typesAndEnums";

export type SettingsToViewInterface = {
    ensembleIdents: RegularEnsembleIdent[];
    tableName: string | null;
    saturationAxisName: string | null;
    curveNames: string[];
    satnums: number[];
    curveType: CurveType;
    visualizationSettings: VisualizationSettings;
    isRealizationDataQueryEnabled: boolean;
    validRealizationNumbers: number[];
    tableDefinitionRealizations: (number[] | null)[];
    highlightedRealization: number | null;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    ensembleIdents: (get) => get(selectedEnsembleIdentsAtom).value,
    tableName: (get) => get(selectedTableNameAtom).value,
    saturationAxisName: (get) => get(selectedSaturationAxisNameAtom).value,
    curveNames: (get) => get(selectedCurveNamesAtom).value,
    satnums: (get) => get(selectedSatnumsAtom).value,
    curveType: (get) => get(selectedCurveTypeAtom),
    visualizationSettings: (get) => get(visualizationSettingsAtom),
    isRealizationDataQueryEnabled: (get) => get(isRealizationDataQueryEnabledAtom),
    validRealizationNumbers: (get) => get(validRealizationNumbersAtom),
    tableDefinitionRealizations: (get) => get(tableDefinitionRealizationsAtom),
    highlightedRealization: (get) => get(highlightedRealizationAtom),
};
