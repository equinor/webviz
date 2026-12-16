import type { InterfaceEffects } from "@framework/Module";
import type { SettingsToViewInterface } from "@modules/InplaceVolumesTable/interfaces";

import {
    groupByIndicesAtom,
    areTableDefinitionSelectionsValidAtom,
    areTableNamesAvailableAtom,
    filterAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
    resultNamesAtom,
    sensitivitySelectionAtom,
    statisticOptionsAtom,
    statisticsLayoutAtom,
    tableTypeAtom,
} from "./baseAtoms";

export const settingsToViewInterfaceEffects: InterfaceEffects<SettingsToViewInterface> = [
    (getInterfaceValue, setAtomValue) => {
        const filter = getInterfaceValue("filter");
        setAtomValue(filterAtom, filter);
    },
    (getInterfaceValue, setAtomValue) => {
        const resultNames = getInterfaceValue("resultNames");
        setAtomValue(resultNamesAtom, resultNames);
    },
    (getInterfaceValue, setAtomValue) => {
        const groupByIndices = getInterfaceValue("groupByIndices");
        setAtomValue(groupByIndicesAtom, groupByIndices);
    },
    (getInterfaceValue, setAtomValue) => {
        const tableType = getInterfaceValue("tableType");
        setAtomValue(tableTypeAtom, tableType);
    },
    (getInterfaceValue, setAtomValue) => {
        const statisticOptions = getInterfaceValue("statisticOptions");
        setAtomValue(statisticOptionsAtom, statisticOptions);
    },
    (getInterfaceValue, setAtomValue) => {
        const statisticsLayout = getInterfaceValue("statisticsLayout");
        setAtomValue(statisticsLayoutAtom, statisticsLayout);
    },
    (getInterfaceValue, setAtomValue) => {
        const areTableDefinitionSelectionsValid = getInterfaceValue("areTableDefinitionSelectionsValid");
        setAtomValue(areTableDefinitionSelectionsValidAtom, areTableDefinitionSelectionsValid);
    },
    (getInterfaceValue, setAtomValue) => {
        setAtomValue(areTableNamesAvailableAtom, getInterfaceValue("areTableNamesAvailable"));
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
];
