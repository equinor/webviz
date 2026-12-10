import { atom } from "jotai";

import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";

import type { SettingValueWithValidity } from "../../typesAndEnums";

export const ensembleIdentsAtom = atom<SettingValueWithValidity<RegularEnsembleIdent[]>>({
    value: [],
    isValidInContext: false,
});
export const tableNameAtom = atom<SettingValueWithValidity<string | null>>({ value: null, isValidInContext: false });
export const saturationAxisNameAtom = atom<SettingValueWithValidity<string | null>>({
    value: null,
    isValidInContext: false,
});
export const curveNamesAtom = atom<SettingValueWithValidity<string[]>>({ value: [], isValidInContext: false });
export const satnumsAtom = atom<SettingValueWithValidity<number[]>>({ value: [], isValidInContext: false });
export const validRealizationNumbersAtom = atom<number[]>([]);
export const tableDefinitionRealizationsAtom = atom<(number[] | null)[]>([]);
