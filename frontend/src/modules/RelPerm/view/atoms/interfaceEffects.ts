import type { InterfaceEffects } from "@framework/Module";

import type { SettingsToViewInterface } from "../../interfaces";

import {
    curveNamesAtom,
    satnumsAtom,
    saturationAxisNameAtom,
    ensembleIdentsWithTableDefinitionAtom,
    tableNameAtom,
} from "./baseAtoms";

export const settingsToViewInterfaceEffects: InterfaceEffects<SettingsToViewInterface> = [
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
        setAtomValue(ensembleIdentsWithTableDefinitionAtom, getInterfaceValue("ensembleIdentsWithTableDefinition"));
    },
];
