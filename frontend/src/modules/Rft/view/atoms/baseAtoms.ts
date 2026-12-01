import { atom } from "jotai";

import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";

import type {
    SettingValueWithValidity,
    SettingValueWithValidityAndLoading,
    VisualizationSettings,
} from "../../typesAndEnums";

export const ensembleIdentsAtom = atom<SettingValueWithValidity<RegularEnsembleIdent[]>>({
    value: [],
    isValidInContext: false,
});
export const wellNameAtom = atom<SettingValueWithValidity<string | null>>({ value: null, isValidInContext: false });
export const responseNameAtom = atom<SettingValueWithValidity<string | null>>({
    value: null,
    isValidInContext: false,
});
export const timestampAtom = atom<SettingValueWithValidityAndLoading<number | null>>({
    value: null,
    isValidInContext: false,
    isLoading: false,
});
export const validRealizationNumbersAtom = atom<number[]>([]);
export const highlightedRealizationAtom = atom<number | null>(null);
export const visualizationSettingsAtom = atom<VisualizationSettings>({
    showIndividualRealizations: false,
    showStatisticalLines: false,
    showStatisticalFan: false,
    showObservations: false,
    selectedStatistics: [],
});
export const showDepthLineAtom = atom<boolean>(false);
