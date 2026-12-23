import type { InterfaceEffects } from "@framework/Module";

import type { SettingsToViewInterface } from "../../interfaces";

import {
    ensembleIdentsAtom,
    highlightedRealizationAtom,
    responseNameAtom,
    showDepthLineAtom,
    timestampAtom,
    validRealizationNumbersAtom,
    visualizationSettingsAtom,
    wellNameAtom,
} from "./baseAtoms";

export const settingsToViewInterfaceEffects: InterfaceEffects<SettingsToViewInterface> = [
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(ensembleIdentsAtom, getInterfaceValue("ensembleIdents"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(wellNameAtom, getInterfaceValue("wellName"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(responseNameAtom, getInterfaceValue("responseName"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(timestampAtom, getInterfaceValue("timestamp"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(validRealizationNumbersAtom, getInterfaceValue("validRealizationNumbers"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(highlightedRealizationAtom, getInterfaceValue("highlightedRealization"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(visualizationSettingsAtom, getInterfaceValue("visualizationSettings"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(showDepthLineAtom, getInterfaceValue("showDepthLine"));
    },
];
