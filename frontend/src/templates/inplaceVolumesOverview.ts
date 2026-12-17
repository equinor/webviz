import { SyncSettingKey } from "@framework/SyncSettings";
import type { Template } from "@framework/TemplateRegistry";
import { createTemplateModuleInstance, TemplateRegistry } from "@framework/TemplateRegistry";
import { TableOriginKey, TableType } from "@modules/_shared/InplaceVolumes/types";
import { PlotType } from "@modules/InplaceVolumesNew/typesAndEnums";
import { StatisticsLayout } from "@modules/InplaceVolumesTable/types";

const resultNames = ["STOIIP", "GIIP"];

const template: Template = {
    name: "Inplace Volumes Overview",
    description: "Explore STOIIP and GIIP distributions and volume statistics by zone and region.",
    moduleInstances: [
        ...resultNames.map((resultName, index) =>
            createTemplateModuleInstance("InplaceVolumesNew", {
                layout: {
                    relHeight: 0.5,
                    relWidth: 0.5,
                    relX: index * 0.5,
                    relY: 0,
                },
                syncedSettings: [SyncSettingKey.INPLACE_VOLUMES_FILTER],
                initialState: {
                    settings: {
                        resultName,
                        plotType: PlotType.HISTOGRAM,
                        groupBy: TableOriginKey.ENSEMBLE,
                        colorBy: TableOriginKey.ENSEMBLE,
                        showTable: true,
                    },
                },
            }),
        ),
        createTemplateModuleInstance("InplaceVolumesTable", {
            layout: {
                relHeight: 0.5,
                relWidth: 1,
                relX: 0,
                relY: 0.5,
            },
            initialState: {
                settings: {
                    selectedTableType: TableType.STATISTICAL,
                    selectedStatisticsLayout: StatisticsLayout.RESPONSES_AS_ROWS,
                    selectedResultNames: resultNames,
                    selectedGroupByIndices: ["ZONE", "REGION"],
                },
            },
        }),
    ],
};

TemplateRegistry.registerTemplate(template);
