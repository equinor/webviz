import React from "react";

import { useAtomValue } from "jotai";

import { useDashboardSettingValue } from "@framework/DashboardSettings/adapters/react";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { HoverTopic, useHoverValue } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useColorSet } from "@framework/WorkbenchSettings";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE } from "@modules/_shared/InplaceVolumes/sensitivityUtils";

import type { Interfaces } from "../interfaces";

import {
    areTableDefinitionSelectionsValidAtom,
    areTableNamesAvailableAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
} from "./atoms/baseAtoms";
import { areSelectedTablesComparableAtom } from "./atoms/derivedAtoms";
import { aggregatedTableDataQueriesAtom } from "./atoms/queryAtoms";
import { InplacePlot } from "./components/InplacePlot";
import { InplaceTable } from "./components/InplaceTable";
import { useMakeViewStatusWriterMessages } from "./hooks/useMakeViewStatusWriterMessages";
import { useBuildPlotAndTable } from "./hooks/usePlotAndTableBuilder";
import { usePublishToDataChannels } from "./hooks/usePublishToDataChannels";

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const colorSet = useColorSet(props.workbenchSettings);

    const moduleInstanceId = props.viewContext.getInstanceIdString();
    const hoveredRegion = useHoverValue(HoverTopic.REGION, props.hoverService, moduleInstanceId);
    const hoveredZone = useHoverValue(HoverTopic.ZONE, props.hoverService, moduleInstanceId);
    const hoveredFacies = useHoverValue(HoverTopic.FACIES, props.hoverService, moduleInstanceId);

    const aggregatedTableDataQueries = useAtomValue(aggregatedTableDataQueriesAtom);
    const areSelectedTablesComparable = useAtomValue(areSelectedTablesComparableAtom);
    const areTableDefinitionSelectionsValid = useAtomValue(areTableDefinitionSelectionsValidAtom);
    const areTableNamesAvailable = useAtomValue(areTableNamesAvailableAtom);
    const isSensitivityEnsembleSelectionBlocked = useAtomValue(isSensitivityEnsembleSelectionBlockedAtom);
    const filter = props.viewContext.useSettingsToViewInterfaceValue("filter");
    const showStatisticsTable = props.viewContext.useSettingsToViewInterfaceValue("showTable");
    const resultName = props.viewContext.useSettingsToViewInterfaceValue("resultName");
    const subplotBy = props.viewContext.useSettingsToViewInterfaceValue("subplotBy");
    const colorBy = props.viewContext.useSettingsToViewInterfaceValue("colorBy");

    const dashboardRealization =
        useDashboardSettingValue(props.dashboardSettingsService, REALIZATION_DASHBOARD_SETTING) ?? null;

    useMakeViewStatusWriterMessages(props.viewContext, ensembleSet, resultName, subplotBy, colorBy);

    const plotAndTableData = useBuildPlotAndTable(
        props.viewContext,
        ensembleSet,
        colorSet,
        dashboardRealization,
        hoveredRegion,
        hoveredZone,
        hoveredFacies,
    );

    usePublishToDataChannels(props.viewContext, ensembleSet, colorSet, plotAndTableData?.table);

    // Ordered from lowest to highest priority within each kind, as a later message overrides an earlier one.
    let infoMessage: string | undefined;
    let warningMessage: string | undefined;
    let errorMessage: string | undefined;

    if (!areTableDefinitionSelectionsValid) {
        infoMessage = "Invalid selection - see the settings.";
    }

    if (filter.ensembleIdents.length > 0 && !areTableNamesAvailable) {
        warningMessage = `No inplace volumes tables available for the selected ensemble${filter.ensembleIdents.length > 1 ? "s" : ""}.`;
    }

    if (!areSelectedTablesComparable) {
        errorMessage =
            "Selected inplace volumes tables are not comparable due to mismatching fluids, result names or index columns";
    }
    if (aggregatedTableDataQueries.allQueriesFailed) {
        errorMessage = "Failed to load inplace volumes table data";
    }
    if (isSensitivityEnsembleSelectionBlocked) {
        errorMessage = SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE;
    }

    return (
        <ContentMessageWrapper
            className="flex flex-col"
            blocking={aggregatedTableDataQueries.isFetching}
            infoMessage={infoMessage}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
        >
            {plotAndTableData && <InplacePlot makePlots={plotAndTableData.makePlots} />}
            {showStatisticsTable && plotAndTableData && (
                <InplaceTable statisticsTableData={plotAndTableData.statisticsTableData} />
            )}
        </ContentMessageWrapper>
    );
}
