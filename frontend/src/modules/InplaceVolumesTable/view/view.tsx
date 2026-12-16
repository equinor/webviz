import React from "react";

import { useAtomValue } from "jotai";

import type { HoverData } from "@framework/HoverService";
import { HoverTopic, usePublishHoverValues } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { CircularProgress } from "@lib/components/CircularProgress";
import { ContentMessage, ContentMessageType } from "@modules/_shared/components/ContentMessage/contentMessage";
import { SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { ColumnType } from "@modules/_shared/InplaceVolumes/Table";

import type { Interfaces } from "../interfaces";

import {
    areTableDefinitionSelectionsValidAtom,
    filterAtom,
    isSensitivityEnsembleSelectionBlockedAtom,
} from "./atoms/baseAtoms";
import { highlightedRealizationAtom } from "./atoms/dashboardSettingAtoms";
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
    const filter = useAtomValue(filterAtom);

    useMakeViewStatusWriterMessages(props.viewContext, ensembleSet);

    // Build table headings and rows
    const { headings: tableColumnConfig, tableRows, sortScopeColumnKey } = useTableBuilder();

    const highlightedRealization = useAtomValue(highlightedRealizationAtom);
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

    function makeStatusContent(): React.ReactNode | null {
        // E.g. the selected ensemble has no inplace volumes tables, which the settings warn about on the ensemble field
        if (filter.ensembleIdents.length > 0 && filter.tableNames.length === 0) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>
                    No inplace volumes tables available for the selected ensemble(s).
                </ContentMessage>
            );
        }
        if (!areTableDefinitionSelectionsValid) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>Invalid selection - see the settings.</ContentMessage>
            );
        }
        if (isSensitivityEnsembleSelectionBlocked) {
            return (
                <ContentMessage type={ContentMessageType.ERROR}>
                    {SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE}
                </ContentMessage>
            );
        }
        if (haveAllQueriesFailed) {
            return (
                <ContentMessage type={ContentMessageType.ERROR}>
                    Failed to load inplace volumes table data
                </ContentMessage>
            );
        }
        if (!areSelectedTablesComparable) {
            return (
                <ContentMessage type={ContentMessageType.ERROR}>
                    Selected inplace volumes tables are not comparable due to mismatching fluids, result names or index
                    columns
                </ContentMessage>
            );
        }
        // If a user selects a single table first and initiates a fetch but then selects a set of tables that are not comparable,
        // the pending state is not shown: the query is still fetching, but the tables are not comparable.
        if (isQueryFetching) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>
                    <CircularProgress />
                </ContentMessage>
            );
        }

        return null;
    }

    return (
        makeStatusContent() ?? (
            <InplaceVolumesTable
                columnsConfig={tableColumnConfig}
                rows={tableRows}
                highlightedRowIds={highlightedRowIds}
                sortScopeColumnKey={sortScopeColumnKey}
                onHover={handleTableHover}
                onDownload={handleDownloadCsv}
                ensembleSet={ensembleSet}
            />
        )
    );
}
