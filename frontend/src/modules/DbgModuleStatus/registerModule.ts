import { ModuleCategory, ModuleDevState, type ModuleInterfaceTypes } from "@framework/Module";
import { ModuleRegistry } from "@framework/ModuleRegistry";

export const MODULE_NAME = "DbgModuleStatus";

ModuleRegistry.registerModule<ModuleInterfaceTypes>({
    moduleName: MODULE_NAME,
    defaultTitle: "Debug Module Status",
    category: ModuleCategory.DEBUG,
    devState: ModuleDevState.DEV,
    description:
        "Reports synthetic warnings, errors, retryable errors and invalid settings to evaluate the module status GUI.",
});
