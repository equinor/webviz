import React from "react";

import { useAtomValue } from "jotai";

import { useDashboardSettingValue } from "@framework/DashboardSettings/adapters/react";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import type { HoverData } from "@framework/HoverService";
import { HoverTopic, usePublishHoverValues } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { ColumnType } from "@modules/_shared/InplaceVolumes/Table";

import type { Interfaces } from "../interfaces";

import {
    areTableDefinitionSelectionsValidAtom,
    areTableNamesAvailableAtom,
    filterAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
} from "./atoms/baseAtoms";
import { areSelectedTablesComparableAtom, haveAllQueriesFailedAtom, isQueryFetchingAtom } from "./atoms/derivedAtoms";
import { InplaceVolumesTable } from "./components/inplaceVolumesTable";
import { useDownloadCsv } from "./hooks/useDownloadCsv";
import { useMakeViewStatusWriterMessages } from "./hooks/useMakeViewStatusWriterMessages";
import { useTableBuilder } from "./hooks/useTableBuilder";
import type { TableColumnsConfig, TableRow } from "./types";

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);

    const haveAllQueriesFailed = useAtomValue(haveAllQueriesFailedAtom);
    const isQueryFetching = useAtomValue(isQueryFetchingAtom);
    const areSelectedTablesComparable = useAtomValue(areSelectedTablesComparableAtom);
    const isSensitivityEnsembleSelectionBlocked = useAtomValue(isSensitivityEnsembleSelectionBlockedAtom);
    const areTableDefinitionSelectionsValid = useAtomValue(areTableDefinitionSelectionsValidAtom);
    const areTableNamesAvailable = useAtomValue(areTableNamesAvailableAtom);
    const filter = useAtomValue(filterAtom);

    useMakeViewStatusWriterMessages(props.viewContext, ensembleSet);

    // Build table headings and rows
    const { headings: tableColumnConfig, tableRows, sortScopeColumnKey } = useTableBuilder();

    const highlightedRealization =
        useDashboardSettingValue(props.dashboardSettingsService, REALIZATION_DASHBOARD_SETTING) ?? null;
    const highlightedRowIds = React.useMemo(() => {
        const realizationColumnKey = Object.keys(tableColumnConfig).find(
            (key) => tableColumnConfig[key].columnType === ColumnType.REAL,
        );
        if (highlightedRealization === null) {
            return null;
        }
        if (!realizationColumnKey) {
            return [];
        }
        return tableRows
            .filter((row) => Number(row[realizationColumnKey]) === highlightedRealization)
            .map((row) => row.__id);
    }, [highlightedRealization, tableColumnConfig, tableRows]);

    const handleDownloadCsv = useDownloadCsv(tableColumnConfig, ensembleSet);
    const publishHoverValues = usePublishHoverValues(props.hoverService, props.viewContext.getInstanceIdString());

    const handleTableHover = React.useCallback(
        function handleTableHover(row: TableRow<TableColumnsConfig> | null) {
            if (!row) {
                publishHoverValues({});
                return;
            }

            const updates: Partial<HoverData> = {};

            const regionColumnKey = Object.keys(row).find((key) => key.toUpperCase() === "REGION");
            if (regionColumnKey) {
                const regionName = row[regionColumnKey]?.toString();
                if (regionName) {
                    updates[HoverTopic.REGION] = regionName;
                }
            }
            const zoneColumnKey = Object.keys(row).find((key) => key.toUpperCase() === "ZONE");
            if (zoneColumnKey) {
                const zoneName = row[zoneColumnKey]?.toString();
                if (zoneName) {
                    updates[HoverTopic.ZONE] = zoneName;
                }
            }
            const faciesColumnKey = Object.keys(row).find((key) => key.toUpperCase() === "FACIES");
            if (faciesColumnKey) {
                const faciesName = row[faciesColumnKey]?.toString();
                if (faciesName) {
                    updates[HoverTopic.FACIES] = faciesName;
                }
            }

            publishHoverValues(updates);
        },
        [publishHoverValues],
    );

    // Ordered from lowest to highest priority within each kind, as a later message overrides an earlier one.
    // An error message takes precedence over an info message in the wrapper.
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
    if (haveAllQueriesFailed) {
        errorMessage = "Failed to load inplace volumes table data";
    }
    if (isSensitivityEnsembleSelectionBlocked) {
        errorMessage = SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE;
    }

    return (
        <ContentMessageWrapper
            blocking={isQueryFetching}
            infoMessage={infoMessage}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
        >
            <InplaceVolumesTable
                columnsConfig={tableColumnConfig}
                rows={tableRows}
                highlightedRowIds={highlightedRowIds}
                sortScopeColumnKey={sortScopeColumnKey}
                onHover={handleTableHover}
                onDownload={handleDownloadCsv}
                ensembleSet={ensembleSet}
            />
        </ContentMessageWrapper>
    );
}
