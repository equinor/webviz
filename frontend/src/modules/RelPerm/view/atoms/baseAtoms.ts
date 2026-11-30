import { atom } from "jotai";

import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";

export const ensembleIdentsAtom = atom<RegularEnsembleIdent[]>([]);
export const tableNameAtom = atom<string | null>(null);
export const saturationAxisNameAtom = atom<string | null>(null);
export const curveNamesAtom = atom<string[]>([]);
export const satnumsAtom = atom<number[]>([]);
export const isRealizationDataQueryEnabledAtom = atom<boolean>(false);
export const validRealizationNumbersAtom = atom<number[]>([]);
export const tableDefinitionRealizationsAtom = atom<(number[] | null)[]>([]);
