import type { InterfaceEffects } from "@framework/Module";

import type { SettingsToViewInterface } from "../../interfaces";

import {
    isRealizationDataQueryEnabledAtom,
    curveNamesAtom,
    ensembleIdentsAtom,
    satnumsAtom,
    saturationAxisNameAtom,
    tableDefinitionRealizationsAtom,
    tableNameAtom,
    validRealizationNumbersAtom,
} from "./baseAtoms";

export const settingsToViewInterfaceEffects: InterfaceEffects<SettingsToViewInterface> = [
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(ensembleIdentsAtom, getInterfaceValue("ensembleIdents"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(tableNameAtom, getInterfaceValue("tableName"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(saturationAxisNameAtom, getInterfaceValue("saturationAxisName"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(curveNamesAtom, getInterfaceValue("curveNames"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(satnumsAtom, getInterfaceValue("satnums"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(isRealizationDataQueryEnabledAtom, getInterfaceValue("isRealizationDataQueryEnabled"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(validRealizationNumbersAtom, getInterfaceValue("validRealizationNumbers"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(tableDefinitionRealizationsAtom, getInterfaceValue("tableDefinitionRealizations"));
    },
];
