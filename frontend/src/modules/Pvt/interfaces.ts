import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import { selectedGroupByAtom, selectedDependentVariablesAtom, selectedPhaseAtom } from "./settings/atoms/baseAtoms";
import { highlightedRealizationAtom, pvtDataAccessorWithStatusAtom } from "./settings/atoms/derivedAtoms";
import { selectedEnsembleIdentsAtom, selectedPvtNumsAtom } from "./settings/atoms/persistableFixableAtoms";
import type { GroupBy, PhaseType, PressureDependentVariable, PvtDataAccessorWithStatus } from "./typesAndEnums";

type SettingsToViewInterface = {
    selectedPhase: PhaseType;
    selectedGroupBy: GroupBy;
    selectedDependentVariables: PressureDependentVariable[];
    selectedEnsembleIdents: RegularEnsembleIdent[];
    highlightedRealization: number | null;
    pvtDataAccessorWithStatus: PvtDataAccessorWithStatus;

    // Null while the selection is invalid, so that no plot is made for it
    selectedPvtNums: number[] | null;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    selectedPhase: (get) => {
        return get(selectedPhaseAtom);
    },
    selectedGroupBy: (get) => {
        return get(selectedGroupByAtom);
    },
    selectedDependentVariables: (get) => {
        return get(selectedDependentVariablesAtom);
    },
    selectedEnsembleIdents: (get) => {
        return get(selectedEnsembleIdentsAtom).value;
    },
    selectedPvtNums: (get) => {
        const selectedPvtNums = get(selectedPvtNumsAtom);
        return selectedPvtNums.isValidInContext ? selectedPvtNums.value : null;
    },
    pvtDataAccessorWithStatus: (get) => {
        return get(pvtDataAccessorWithStatusAtom);
    },
    highlightedRealization: (get) => {
        return get(highlightedRealizationAtom);
    },
};
