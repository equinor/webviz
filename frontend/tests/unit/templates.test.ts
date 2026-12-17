import { describe, expect, test, vi } from "vitest";

import { AtomStoreMaster } from "@framework/AtomStoreMaster";
import { Dashboard } from "@framework/internal/Dashboard";
import { Module } from "@framework/Module";
import { SyncSettingKey } from "@framework/SyncSettings";
import { TemplateRegistry } from "@framework/TemplateRegistry";
import * as plotSettings from "@modules/InplaceVolumesNew/settings/persistence";
import * as tableSettings from "@modules/InplaceVolumesTable/settings/persistence";
import { StatisticsLayout } from "@modules/InplaceVolumesTable/types";

import "@modules/registerAllModules";
import "../../src/templates/registerAllTemplates";

// `registerAllModules` reads debug flags from `localStorage` (absent in the node test environment) on import,
// so it must be stubbed before the imports above are evaluated.
vi.hoisted(() => {
    vi.stubGlobal("localStorage", { getItem: () => null });
});

// Creating a module instance fires off a lazy, un-awaited import of the module's code (`loadModule.tsx`), which
// would still be in flight when the test environment is torn down. Template wiring only depends on the module
// registration, so skip the import.
vi.spyOn(
    Module.prototype as unknown as { maybeImportSelf: () => Promise<void> },
    "maybeImportSelf",
).mockResolvedValue();

describe("Templates", () => {
    const templates = TemplateRegistry.getRegisteredTemplates();

    test("at least one template is registered", () => {
        expect(templates.length).toBeGreaterThan(0);
    });

    test("the inplace overview links the two response plots but keeps the zone and region table independent", () => {
        const stores = new AtomStoreMaster();
        const dashboard = Dashboard.fromTemplate(TemplateRegistry.getTemplate("Inplace Volumes Overview"), stores);
        const [oil, gas, table] = dashboard.getModuleInstances();

        const plots = [oil, gas].map((plot) => {
            plot.makeSerializer({
                serializeStateFunctions: { settings: plotSettings.serializeSettings },
                deserializeStateFunctions: { settings: plotSettings.deserializeSettings },
            });
            plot.initialize();
            expect(plot.isSyncedSetting(SyncSettingKey.INPLACE_VOLUMES_FILTER)).toBe(true);
            return plotSettings.serializeSettings(stores.getAtomStoreForModuleInstance(plot.getId())!.get);
        });
        expect(plots.map((settings) => settings.resultName)).toEqual(["STOIIP", "GIIP"]);

        table.makeSerializer({
            serializeStateFunctions: { settings: tableSettings.serializeSettings },
            deserializeStateFunctions: { settings: tableSettings.deserializeSettings },
        });
        table.initialize();
        expect(table.isSyncedSetting(SyncSettingKey.INPLACE_VOLUMES_FILTER)).toBe(false);
        expect(tableSettings.serializeSettings(stores.getAtomStoreForModuleInstance(table.getId())!.get)).toMatchObject({
            selectedResultNames: ["STOIIP", "GIIP"],
            selectedGroupByIndices: ["ZONE", "REGION"],
            selectedStatisticsLayout: StatisticsLayout.RESPONSES_AS_ROWS,
        });
        dashboard.beforeDestroy();
    });

    // Resolves module names, instance references, data channels and receivers of each template
    test.each(templates.map((template) => [template.name, template] as const))(
        "template '%s' can be instantiated",
        (_name, template) => {
            expect(() => Dashboard.fromTemplate(template, new AtomStoreMaster())).not.toThrow();
        },
    );
});
