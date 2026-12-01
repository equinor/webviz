import type { InterfaceEffects } from "@framework/Module";
import type { SettingsToViewInterface } from "@modules/InplaceVolumesNew/interfaces";

import {
    areTableDefinitionSelectionsValidAtom,
    colorByAtom,
    filterAtom,
    highlightedRealizationAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
    plotTypeAtom,
    resultNameAtom,
    selectorColumnAtom,
    sensitivitySelectionAtom,
    subplotByAtom,
} from "./baseAtoms";

export const settingsToViewInterfaceEffects: InterfaceEffects<SettingsToViewInterface> = [
    (getInterfaceValue, setAtomValue) => {
        const filter = getInterfaceValue("filter");
        setAtomValue(filterAtom, filter);
    },
    (getInterfaceValue, setAtomValue) => {
        const resultName = getInterfaceValue("resultName");
        setAtomValue(resultNameAtom, resultName);
    },
    (getInterfaceValue, setAtomValue) => {
        const selectorColumn = getInterfaceValue("selectorColumn");
        setAtomValue(selectorColumnAtom, selectorColumn);
    },
    (getInterfaceValue, setAtomValue) => {
        const subplotBy = getInterfaceValue("subplotBy");
        setAtomValue(subplotByAtom, subplotBy);
    },
    (getInterfaceValue, setAtomValue) => {
        const plotType = getInterfaceValue("plotType");
        setAtomValue(plotTypeAtom, plotType);
    },
    (getInterfaceValue, setAtomValue) => {
        const colorBy = getInterfaceValue("colorBy");
        setAtomValue(colorByAtom, colorBy);
    },
    (getInterfaceValue, setAtomValue) => {
        const areTableDefinitionSelectionsValid = getInterfaceValue("areTableDefinitionSelectionsValid");
        setAtomValue(areTableDefinitionSelectionsValidAtom, areTableDefinitionSelectionsValid);
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(sensitivitySelectionAtom, getInterfaceValue("sensitivitySelection"));
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(
            isSensitivityEnsembleSelectionBlockedAtom,
            getInterfaceValue("isSensitivityEnsembleSelectionBlocked"),
        );
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(highlightedRealizationAtom, getInterfaceValue("highlightedRealization"));
    },
];
