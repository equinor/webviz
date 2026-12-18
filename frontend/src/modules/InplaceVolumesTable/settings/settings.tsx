import React from "react";

import { useAtom, useAtomValue } from "jotai";

import { InplaceVolumesStatistic_api } from "@api";
import { useApplyInitialSettingsToState } from "@framework/InitialSettings";
import type { ModuleSettingsProps } from "@framework/Module";
import type { InplaceVolumesFilterSettings } from "@framework/types/inplaceVolumesFilterSettings";
import { FIXUP } from "@framework/utils/atomUtils";
import { areEnsembleIdentListsEqual } from "@framework/utils/ensembleIdentUtils";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { Combobox } from "@lib/components/Combobox";
import type { ComboboxItem } from "@lib/components/Combobox/types";
import { Setting } from "@lib/components/Setting";
import { useDebouncedOnChange } from "@lib/hooks/usedDebouncedStateEmit";
import { InplaceVolumesFilterComponent } from "@modules/_shared/components/InplaceVolumesFilterComponent";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import {
    getSensitivityCaseOptions,
    SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE,
} from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { IndexValueCriteria } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import { makeTableNamesWarning } from "@modules/_shared/InplaceVolumes/tableNamesWarning";
import {
    InplaceVolumesStatisticEnumToStringMapping,
    isFluidSpecificResultName,
    TableOriginKey,
    TableType,
    TableTypeToStringMapping,
} from "@modules/_shared/InplaceVolumes/types";
import { createHoverTextForVolume } from "@modules/_shared/InplaceVolumes/volumeStringUtils";

import type { Interfaces } from "../interfaces";
import { StatisticsLayout, StatisticsLayoutToStringMapping } from "../types";

import {
    selectedIndexValueCriteriaAtom,
    selectedStatisticOptionsAtom,
    selectedStatisticsLayoutAtom,
    selectedTableTypeAtom,
} from "./atoms/baseAtoms";
import { sensitivityModeAtom, tableDefinitionsAccessorAtom } from "./atoms/derivedAtoms";
import {
    selectedEnsembleIdentsAtom,
    selectedGroupByIndicesAtom,
    selectedIndicesWithValuesAtom,
    selectedResultNamesAtom,
    selectedSensitivityCasesAtom,
    selectedTableNamesAtom,
} from "./atoms/persistableFixableAtoms";
import { tableDefinitionsQueryAtom } from "./atoms/queryAtoms";
import { useMakeSettingsStatusWriterMessages } from "./hooks/useMakeSettingsStatusWriterMessages";

const DEBOUNCE_TIME_MS = 1500;

export function Settings(props: ModuleSettingsProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);

    const tableDefinitionsQuery = useAtomValue(tableDefinitionsQueryAtom);
    const tableDefinitionsAccessor = useAtomValue(tableDefinitionsAccessorAtom);
    const sensitivityMode = useAtomValue(sensitivityModeAtom);
    const [selectedSensitivityCases, setSelectedSensitivityCases] = useAtom(selectedSensitivityCasesAtom);

    const [selectedEnsembleIdents, setSelectedEnsembleIdents] = useAtom(selectedEnsembleIdentsAtom);
    const [selectedTableNames, setSelectedTableNames] = useAtom(selectedTableNamesAtom);
    const [selectedIndicesWithValues, setSelectedIndicesWithValues] = useAtom(selectedIndicesWithValuesAtom);
    const [selectedIndexValueCriteria, setSelectedIndexValueCriteria] = useAtom(selectedIndexValueCriteriaAtom);

    // Local form settings that all have a debounce
    const [settledSelectedTableType, setSettledSelectedTableType] = useAtom(selectedTableTypeAtom);
    const [selectedTableType, setSelectedTableTypeChange] = useDebouncedOnChange<TableType>(
        settledSelectedTableType,
        setSettledSelectedTableType,
        DEBOUNCE_TIME_MS,
    );

    const [settledSelectedStatisticOptions, setSettledSelectedStatisticOptions] = useAtom(selectedStatisticOptionsAtom);
    const [selectedStatisticOptions, setStatisticOptionsChange] = useDebouncedOnChange(
        settledSelectedStatisticOptions,
        setSettledSelectedStatisticOptions,
        DEBOUNCE_TIME_MS,
    );

    const [settledSelectedStatisticsLayout, setSettledSelectedStatisticsLayout] = useAtom(selectedStatisticsLayoutAtom);
    const [selectedStatisticsLayout, setSelectedStatisticsLayoutChange] = useDebouncedOnChange<StatisticsLayout>(
        settledSelectedStatisticsLayout,
        setSettledSelectedStatisticsLayout,
        DEBOUNCE_TIME_MS,
    );

    const [settledSelectedResultNames, setSettledSelectedResultNames] = useAtom(selectedResultNamesAtom);
    const [selectedResultNames, setSelectedResultNames] = useDebouncedOnChange(
        settledSelectedResultNames.value,
        setSettledSelectedResultNames,
        DEBOUNCE_TIME_MS,
    );

    const [settledSelectedGroupByIndices, setSettledSelectedGroupByIndices] = useAtom(selectedGroupByIndicesAtom);
    const [selectedGroupByIndices, setSettledGroupByIndices] = useDebouncedOnChange(
        settledSelectedGroupByIndices.value,
        setSettledSelectedGroupByIndices,
        DEBOUNCE_TIME_MS,
    );

    const { handlePanelAnnotationsChange, handlePanelBannerMessagesChange } = useMakeSettingsStatusWriterMessages(
        props.settingsContext,
    );

    useApplyInitialSettingsToState(
        props.initialSettings,
        "selectedIndexValueCriteria",
        "string",
        setSelectedIndexValueCriteria,
    );
    function handleFilterChange(newFilter: InplaceVolumesFilterSettings) {
        const haveEnsemblesChanged = !areEnsembleIdentListsEqual(
            newFilter.ensembleIdents,
            selectedEnsembleIdents.value,
        );
        setSelectedEnsembleIdents(newFilter.ensembleIdents);
        setSelectedTableNames(newFilter.tableNames);
        setSelectedIndicesWithValues(newFilter.indicesWithValues);
        setSelectedIndexValueCriteria(
            newFilter.allowIndicesValuesIntersection
                ? IndexValueCriteria.ALLOW_INTERSECTION
                : IndexValueCriteria.REQUIRE_EQUALITY,
        );
        if (newFilter.sensitivityCases) {
            setSelectedSensitivityCases(newFilter.sensitivityCases);
        }
        if (haveEnsemblesChanged) {
            // Cases belong to the ensemble: fill them in for a new one instead of keeping an empty or stale selection.
            setSelectedSensitivityCases(FIXUP);
        }
    }

    function handleSelectedTableTypeChange(value: string | null) {
        if (value === null) throw new Error("Table type value cannot be null");

        setSelectedTableTypeChange(value as TableType);
    }

    function handleSelectedStatisticsLayoutChange(value: string | null) {
        if (value === null) throw new Error("Statistics layout value cannot be null");

        setSelectedStatisticsLayoutChange(value as StatisticsLayout);
    }

    const isGroupedByFluid = selectedGroupByIndices.includes(TableOriginKey.FLUID);
    const resultNameOptions: ComboboxItem<string>[] = tableDefinitionsAccessor
        .getResultNamesIntersection()
        .map((name) => {
            const requiresFluidGrouping = isFluidSpecificResultName(name) && !isGroupedByFluid;
            return {
                label: name,
                value: name,
                description: requiresFluidGrouping
                    ? `${name} is only defined per fluid. Add FLUID to Grouping to select it.`
                    : createHoverTextForVolume(name),
                disabled: requiresFluidGrouping,
            };
        });

    const groupByIndicesOptions: ComboboxItem<string>[] = [];
    for (const indicesWithValues of tableDefinitionsAccessor.getCommonIndicesWithValues()) {
        groupByIndicesOptions.push({ label: indicesWithValues.indexColumn, value: indicesWithValues.indexColumn });
    }

    // Retained values that are no longer available are still shown as chips. When the user changes the selection, they
    // are dropped rather than carried along with the new values.
    function handleResultNamesChange(resultNames: string[]) {
        setSelectedResultNames(resultNames.filter((name) => resultNameOptions.some((option) => option.value === name)));
    }

    function handleGroupByIndicesChange(groupByIndices: string[]) {
        setSettledGroupByIndices(
            groupByIndices.filter((index) => groupByIndicesOptions.some((option) => option.value === index)),
        );
    }

    const statisticOptions = React.useMemo<ComboboxItem<InplaceVolumesStatistic_api>[]>(() => {
        return Object.values(InplaceVolumesStatistic_api).map((v) => {
            return { value: v, label: InplaceVolumesStatisticEnumToStringMapping[v] };
        });
    }, []);

    const selectedResultNamesAnnotations = useMakePersistableFixableAtomAnnotations(selectedResultNamesAtom);
    const selectedGroupByIndicesAnnotations = useMakePersistableFixableAtomAnnotations(selectedGroupByIndicesAtom);
    const selectedSensitivityCasesAnnotations = useMakePersistableFixableAtomAnnotations(selectedSensitivityCasesAtom);

    const selectedIndicesWithValuesAnnotations =
        useMakePersistableFixableAtomAnnotations(selectedIndicesWithValuesAtom);
    const selectedEnsembleIdentsAnnotations = useMakePersistableFixableAtomAnnotations(selectedEnsembleIdentsAtom);
    const selectedTableNamesAnnotations = useMakePersistableFixableAtomAnnotations(selectedTableNamesAtom);

    const tableSettings = (
        <Setting.Section title="Responses and grouping" defaultOpen>
            <Setting.Field label="Table type" stacked>
                <Combobox
                    value={selectedTableType}
                    items={Object.values(TableType).map((val: TableType) => {
                        return { value: val, label: TableTypeToStringMapping[val] };
                    })}
                    onValueChange={handleSelectedTableTypeChange}
                />
            </Setting.Field>
            {settledSelectedTableType === TableType.STATISTICAL && (
                <Setting.Field label="Statistics">
                    <Combobox
                        value={selectedStatisticOptions}
                        items={statisticOptions}
                        multiple
                        showClearAllButton
                        onValueChange={setStatisticOptionsChange}
                    />
                </Setting.Field>
            )}
            {settledSelectedTableType === TableType.STATISTICAL && (
                <Setting.Field label="Statistics layout" stacked>
                    <Combobox
                        value={selectedStatisticsLayout}
                        items={Object.values(StatisticsLayout).map((val: StatisticsLayout) => {
                            return { value: val, label: StatisticsLayoutToStringMapping[val] };
                        })}
                        onValueChange={handleSelectedStatisticsLayoutChange}
                    />
                </Setting.Field>
            )}
            <Setting.Field label="Responses" annotations={selectedResultNamesAnnotations}>
                <Combobox
                    value={selectedResultNames}
                    items={resultNameOptions}
                    multiple
                    selectionMode="chips"
                    showClearAllButton
                    placeholder="Select responses..."
                    onValueChange={handleResultNamesChange}
                />
            </Setting.Field>
            <Setting.Field label="Grouping" annotations={selectedGroupByIndicesAnnotations}>
                <Combobox
                    value={selectedGroupByIndices}
                    items={groupByIndicesOptions}
                    multiple
                    showClearAllButton
                    onValueChange={handleGroupByIndicesChange}
                    placeholder="Select one ore more groups..."
                />
            </Setting.Field>
        </Setting.Section>
    );

    return (
        <Setting.ScrollArea>
            <Setting.Panel
                onAnnotationsChange={handlePanelAnnotationsChange}
                onBannerMessagesChange={handlePanelBannerMessagesChange}
            >
                <InplaceVolumesFilterComponent
                    debounceMs={DEBOUNCE_TIME_MS}
                    ensembleSet={ensembleSet}
                    settingsContext={props.settingsContext}
                    workbenchSession={props.workbenchSession}
                    syncSettingsService={props.syncSettingsService}
                    isPending={tableDefinitionsQuery.isLoading}
                    availableTableNames={tableDefinitionsAccessor.getTableNamesIntersection()}
                    availableIndicesWithValues={tableDefinitionsAccessor.getCommonIndicesWithValues()}
                    selectedEnsembleIdents={selectedEnsembleIdents.value}
                    selectedIndicesWithValues={selectedIndicesWithValues.value}
                    selectedTableNames={selectedTableNames.value}
                    selectedAllowIndicesValuesIntersection={
                        selectedIndexValueCriteria === IndexValueCriteria.ALLOW_INTERSECTION
                    }
                    availableSensitivityCases={
                        sensitivityMode.kind === "active"
                            ? getSensitivityCaseOptions(sensitivityMode.sensitivities)
                            : []
                    }
                    selectedSensitivityCases={selectedSensitivityCases.value}
                    sensitivityCasesAnnotations={selectedSensitivityCasesAnnotations}
                    ensembleDataWarning={[
                        sensitivityMode.kind === "blocked" ? SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE : null,
                        tableDefinitionsQuery.isLoading
                            ? null
                            : makeTableNamesWarning(tableDefinitionsQuery.data, ensembleSet),
                    ]
                        .filter(Boolean)
                        .join(" ")}
                    additionalSettings={tableSettings}
                    areCurrentlySelectedTablesComparable={tableDefinitionsAccessor.getAreTablesComparable()}
                    selectionAnnotations={selectedIndicesWithValuesAnnotations}
                    ensembleAnnotations={selectedEnsembleIdentsAnnotations}
                    tableNamesAnnotations={selectedTableNamesAnnotations}
                    allowDeltaEnsembles
                    onChange={handleFilterChange}
                />
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
