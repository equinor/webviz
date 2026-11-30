import type { InterfaceInitialization } from "@framework/UniDirectionalModuleComponentsInterface";

import { statusScenarioAtom } from "./settings/atoms/baseAtoms";
import type { StatusScenario } from "./typesAndEnums";

type SettingsToViewInterface = {
    scenario: StatusScenario;
};

export type Interfaces = {
    settingsToView: SettingsToViewInterface;
};

export const settingsToViewInterfaceInitialization: InterfaceInitialization<SettingsToViewInterface> = {
    scenario: (get) => {
        return get(statusScenarioAtom);
    },
};
