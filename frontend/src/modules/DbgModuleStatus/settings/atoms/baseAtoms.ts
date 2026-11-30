import { atom } from "jotai";

import { DEFAULT_STATUS_SCENARIO, type StatusScenario } from "../../typesAndEnums";

export const statusScenarioAtom = atom<StatusScenario>(DEFAULT_STATUS_SCENARIO);
