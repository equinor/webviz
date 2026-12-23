import React from "react";

import { useAtom, useAtomValue } from "jotai";

import { Frequency_api, StatisticFunction_api } from "@api";
import { EnsemblePicker } from "@framework/components/EnsemblePicker";
import { ParameterListFilter } from "@framework/components/ParameterListFilter";
import { DashboardControlledSetting } from "@framework/DashboardSettings/components/DashboardControlledSetting";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import type { Parameter } from "@framework/EnsembleParameters";
import { ParameterIdent } from "@framework/EnsembleParameters";
import type { ModuleSettingsProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { SyncSettingKey } from "@framework/SyncSettings";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";
import { useEnsembleRealizationFilterFunc, useEnsembleSet } from "@framework/WorkbenchSession";
import { CheckboxCompositions } from "@lib/components/Checkbox/compositions";
import { Combobox } from "@lib/components/Combobox";
import { Hidden } from "@lib/components/Hidden";
import { NumberInput } from "@lib/components/NumberInput";
import { RadioCompositions } from "@lib/components/Radio/compositions";
import { Select } from "@lib/components/Select";
import { Setting, type SettingAnnotation } from "@lib/components/Setting";
import type { SmartNodeSelectorSelection } from "@lib/components/SmartNodeSelector";
import { SwitchCompositions } from "@lib/components/Switch/compositions";
import { useDebouncedOnChange } from "@lib/hooks/usedDebouncedStateEmit";
import { resolveClassNames } from "@lib/utils/resolveClassNames";
import { VectorSelector } from "@modules/_shared/components/VectorSelector";
import { useSyncSetting } from "@modules/_shared/hooks/useSyncSetting";

import type { Interfaces } from "../interfaces";
import {
    FanchartStatisticOption,
    FanchartStatisticOptionEnumToStringMapping,
    FrequencyEnumToStringMapping,
    GroupBy,
    GroupByEnumToStringMapping,
    StatisticFunctionEnumToStringMapping,
    StatisticsType,
    SubplotLimitDirection,
    SubplotLimitDirectionEnumToStringMapping,
    VisualizationMode,
    VisualizationModeEnumToStringMapping,
} from "../typesAndEnums";

import {
    colorRealizationsByParameterAtom,
    filteredParameterIdentListAtom,
    groupByAtom,
    resampleFrequencyAtom,
    selectedVectorNamesAtom,
    selectedVectorTagsAtom,
    showHistoricalAtom,
    showObservationsAtom,
    showTimestampMarkerAtom,
    statisticsSelectionAtom,
    subplotLimitDirectionAtom,
    subplotMaxDirectionElementsAtom,
    visualizationModeAtom,
} from "./atoms/baseAtoms";
import {
    customVectorDefinitionsAtom,
    ensembleVectorListsHelperAtom,
    isVectorListQueriesFetchingAtom,
    numericAndNonConstantParametersUnionAtom,
    statisticsTypeAtom,
    vectorSelectorDataAtom,
} from "./atoms/derivedAtoms";
import { selectedEnsembleIdentsAtom, selectedParameterIdentStringAtom } from "./atoms/persistableFixableAtoms";
import {
    useInvalidVectorsAnnotation,
    useResampleFrequencyWarningAnnotation,
    useSelectedEnsembleIdentsAnnotations,
    useSelectedParameterIdentStringAnnotations,
    useVectorListQueriesFieldStatus,
} from "./hooks/settingAnnotationHooks";
import { useMakeSettingsStatusWriterMessages } from "./hooks/useMakeSettingsStatusWriterMessages";

export function Settings(props: ModuleSettingsProps<Interfaces>) {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const effectiveTimestamp = props.settingsContext.useViewToSettingsInterfaceValue("effectiveTimestampUtcMs");

    const [resampleFrequency, setResamplingFrequency] = useAtom(resampleFrequencyAtom);
    const [groupBy, setGroupBy] = useAtom(groupByAtom);
    const [subplotLimitDirection, setSubplotLimitDirection] = useAtom(subplotLimitDirectionAtom);
    const [subplotMaxDirectionElements, setSubplotMaxDirectionElements] = useAtom(subplotMaxDirectionElementsAtom);
    const [colorRealizationsByParameter, setColorRealizationsByParameter] = useAtom(colorRealizationsByParameterAtom);
    const [visualizationMode, setVisualizationMode] = useAtom(visualizationModeAtom);
    const [showHistorical, setShowHistorical] = useAtom(showHistoricalAtom);
    const [showObservations, setShowObservations] = useAtom(showObservationsAtom);
    const [showTimestampMarker, setShowTimestampMarker] = useAtom(showTimestampMarkerAtom);
    const [statisticsSelection, setStatisticsSelection] = useAtom(statisticsSelectionAtom);
    const [selectedVectorTags, setSelectedVectorTags] = useAtom(selectedVectorTagsAtom);
    const [selectedVectorNames, setSelectedVectorNames] = useAtom(selectedVectorNamesAtom);
    const [invalidVectorTags, setInvalidVectorTags] = React.useState<string[]>([]);
    const vectorSelectorData = useAtomValue(vectorSelectorDataAtom);
    const customVectorDefinitions = useAtomValue(customVectorDefinitionsAtom);
    const statisticsType = useAtomValue(statisticsTypeAtom);
    const [filteredParameterIdentList, setFilteredParameterIdentList] = useAtom(filteredParameterIdentListAtom);
    const [selectedEnsembleIdents, setSelectedEnsembleIdents] = useAtom(selectedEnsembleIdentsAtom);
    const numericAndNonConstantParametersUnion = useAtomValue(numericAndNonConstantParametersUnionAtom);
    const ensembleVectorListsHelper = useAtomValue(ensembleVectorListsHelperAtom);
    const isVectorListQueriesFetching = useAtomValue(isVectorListQueriesFetchingAtom);
    const [selectedParameterIdentStr, setSelectedParameterIdentStr] = useAtom(selectedParameterIdentStringAtom);

    const vectorSelectorRef = React.useRef<HTMLInputElement>(null);

    const { handlePanelAnnotationsChange } = useMakeSettingsStatusWriterMessages(props.settingsContext);

    // Receive global parameter string and update local state if different
    useSyncSetting({
        syncSettingsService: props.syncSettingsService,
        moduleContext: props.settingsContext,
        syncSettingKey: SyncSettingKey.PARAMETER,
        topic: "global.syncValue.parameter",
        value: selectedParameterIdentStr.value,
        setValue: setSelectedParameterIdentStr,
    });

    function handleSubplotLimitDirectionChange(newLimitDirection: SubplotLimitDirection | null) {
        if (newLimitDirection === null) {
            return;
        }

        setSubplotLimitDirection(newLimitDirection);
    }

    const [immediateSubplotMaxDirectionElements, setImmediateSubplotMaxDirectionElements] = useDebouncedOnChange(
        subplotMaxDirectionElements,
        function handleSubplotMaxDirectionElementsSettle(newValue: number | null) {
            if (newValue === null) {
                return;
            }
            setSubplotMaxDirectionElements(newValue);
        },
        600,
    );

    function handleGroupByChange(newValue: GroupBy) {
        setGroupBy(newValue);
    }

    function handleColorByParameterChange(parameterIdentStrings: string[]) {
        if (parameterIdentStrings.length !== 0) {
            setSelectedParameterIdentStr(parameterIdentStrings[0]);
            return;
        }
        setSelectedParameterIdentStr(null);
    }

    function handleEnsembleSelectChange(ensembleIdentArray: (RegularEnsembleIdent | DeltaEnsembleIdent)[]) {
        setSelectedEnsembleIdents(ensembleIdentArray);
    }

    function handleVectorSelectionChange(selection: SmartNodeSelectorSelection) {
        setInvalidVectorTags(selection.selectedTags.filter((tag) => !tag.isValid).map((tag) => tag.text));
        setSelectedVectorNames(selection.selectedNodes);
        setSelectedVectorTags(selection.selectedTags.map((tag) => tag.text));
    }

    function handleFrequencySelectionChange(newFrequencyStr: string | null) {
        if (newFrequencyStr === null) {
            return;
        }
        const newFreq = newFrequencyStr !== "RAW" ? (newFrequencyStr as Frequency_api) : null;
        setResamplingFrequency(newFreq);
    }

    function handleShowHistorical(isChecked: boolean) {
        setShowHistorical(isChecked);
    }

    function handleShowObservations(checked: boolean) {
        setShowObservations(checked);
    }

    function handleVisualizationModeChange(value: VisualizationMode) {
        setVisualizationMode(value);
    }

    function handleFanchartStatisticsSelectionChange(checked: boolean, statistic: FanchartStatisticOption) {
        setStatisticsSelection((prev) => {
            if (checked) {
                return {
                    IndividualStatisticsSelection: prev.IndividualStatisticsSelection,
                    FanchartStatisticsSelection: prev.FanchartStatisticsSelection
                        ? [...prev.FanchartStatisticsSelection, statistic]
                        : [statistic],
                };
            } else {
                return {
                    IndividualStatisticsSelection: prev.IndividualStatisticsSelection,
                    FanchartStatisticsSelection: prev.FanchartStatisticsSelection
                        ? prev.FanchartStatisticsSelection.filter((item) => item !== statistic)
                        : [],
                };
            }
        });
    }

    const handleParameterListFilterChange = React.useCallback(
        function handleParameterListFilterChange(filteredParameters: Parameter[]) {
            const filteredParamIdents = filteredParameters.map((elm) =>
                ParameterIdent.fromNameAndGroup(elm.name, elm.groupName),
            );

            setFilteredParameterIdentList(filteredParamIdents);
        },
        [setFilteredParameterIdentList],
    );

    function handleIndividualStatisticsSelectionChange(checked: boolean, statistic: StatisticFunction_api) {
        setStatisticsSelection((prev) => {
            if (checked) {
                return {
                    IndividualStatisticsSelection: prev.IndividualStatisticsSelection
                        ? [...prev.IndividualStatisticsSelection, statistic]
                        : [statistic],
                    FanchartStatisticsSelection: prev.FanchartStatisticsSelection,
                };
            } else {
                return {
                    IndividualStatisticsSelection: prev.IndividualStatisticsSelection
                        ? prev.IndividualStatisticsSelection.filter((item) => item !== statistic)
                        : [],
                    FanchartStatisticsSelection: prev.FanchartStatisticsSelection,
                };
            }
        });
    }

    function makeStatisticCheckboxes() {
        if (statisticsType === StatisticsType.FANCHART) {
            return Object.values(FanchartStatisticOption).map((value: FanchartStatisticOption) => {
                return (
                    <CheckboxCompositions.WithLabel
                        key={value}
                        label={FanchartStatisticOptionEnumToStringMapping[value]}
                        checked={statisticsSelection?.FanchartStatisticsSelection?.includes(value)}
                        onCheckedChange={(checked) => {
                            handleFanchartStatisticsSelectionChange(checked, value);
                        }}
                        size="small"
                    />
                );
            });
        }
        if (statisticsType === StatisticsType.INDIVIDUAL) {
            return Object.values(StatisticFunction_api).map((value: StatisticFunction_api) => {
                return (
                    <CheckboxCompositions.WithLabel
                        key={value}
                        label={StatisticFunctionEnumToStringMapping[value]}
                        checked={statisticsSelection?.IndividualStatisticsSelection.includes(value)}
                        onCheckedChange={(checked) => {
                            handleIndividualStatisticsSelectionChange(checked, value);
                        }}
                        size="small"
                    />
                );
            });
        }

        return [];
    }

    const selectedVectorNamesHasHistorical =
        !isVectorListQueriesFetching && ensembleVectorListsHelper.hasAnyHistoricalVector(selectedVectorNames);

    const selectedEnsembleIdentsAnnotations = useSelectedEnsembleIdentsAnnotations();
    const selectedParameterIdentStringAnnotations = useSelectedParameterIdentStringAnnotations();
    const parameterIdentStringAnnotations = colorRealizationsByParameter ? selectedParameterIdentStringAnnotations : [];
    const resampleFrequencyWarningAnnotation = useResampleFrequencyWarningAnnotation();
    const vectorListQueriesFieldStatus = useVectorListQueriesFieldStatus(ensembleSet);
    const invalidVectorsAnnotation = useInvalidVectorsAnnotation(invalidVectorTags);

    const timestampAnnotations: SettingAnnotation[] | undefined =
        !effectiveTimestamp.isDashboardControlled && !effectiveTimestamp.isValidInContext
            ? [
                  {
                      type: "error",
                      message:
                          "The selected timestamp is outside the time range of the plot data. Select a new timestamp in the plot.",
                  },
              ]
            : undefined;

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
                <Setting.Section title="Data" defaultOpen>
                    <Setting.Field label="Ensembles" annotations={selectedEnsembleIdentsAnnotations} stacked>
                        <EnsemblePicker
                            ensembles={ensembleSet.getEnsembleArray()}
                            value={selectedEnsembleIdents.value ?? []}
                            allowDeltaEnsembles={true}
                            ensembleRealizationFilterFunction={useEnsembleRealizationFilterFunc(props.workbenchSession)}
                            onValueChange={handleEnsembleSelectChange}
                        />
                    </Setting.Field>
                    {vectorListQueriesFieldStatus.warningMessage && (
                        <Setting.Banner type="warning" title={vectorListQueriesFieldStatus.warningMessage} report />
                    )}
                    <Setting.Field
                        label={
                            <span className="gap-x-2xs flex items-center">
                                Vectors
                                <span className="font-light">
                                    ({selectedVectorNames.length}/{50})
                                </span>
                            </span>
                        }
                        overlay={vectorListQueriesFieldStatus.overlay}
                        annotations={invalidVectorsAnnotation}
                        contentClassName="flex flex-col gap-y-3xs"
                        stacked
                        labelFor={vectorSelectorRef}
                    >
                        <>
                            <div className="gap-y-xs gap-x-xs flex flex-wrap">
                                <CheckboxCompositions.WithLabel
                                    label="Historical"
                                    checked={showHistorical}
                                    disabled={!selectedVectorNamesHasHistorical}
                                    onCheckedChange={(checked) => handleShowHistorical(checked)}
                                    size="small"
                                />
                                <CheckboxCompositions.WithLabel
                                    label="Observations"
                                    checked={showObservations}
                                    onCheckedChange={handleShowObservations}
                                    size="small"
                                />
                            </div>
                            <VectorSelector
                                data={vectorSelectorData}
                                placeholder="Add new vector..."
                                maxNumSelectedNodes={50}
                                numSecondsUntilSuggestionsAreShown={0.5}
                                onValueChange={handleVectorSelectionChange}
                                customVectorDefinitions={customVectorDefinitions ?? undefined}
                                selectedTags={selectedVectorTags}
                                inputRef={vectorSelectorRef}
                                dataTestId="vector-selector"
                            />
                        </>
                    </Setting.Field>
                    <Setting.Field label="Resampling frequency" warningAnnotation={resampleFrequencyWarningAnnotation}>
                        <Combobox
                            items={[
                                { value: "RAW", label: "None (Raw)" },
                                ...Object.values(Frequency_api).map((val: Frequency_api) => {
                                    return { value: val, label: FrequencyEnumToStringMapping[val] };
                                }),
                            ]}
                            value={resampleFrequency ?? "RAW"}
                            onValueChange={handleFrequencySelectionChange}
                        />
                    </Setting.Field>
                </Setting.Section>
                <Setting.Section title="Plot settings" defaultOpen>
                    <Setting.Field label="Limit subplots by">
                        <div className="gap-x-xs flex w-full min-w-0 items-center">
                            <div className="w-28 shrink-0">
                                <Combobox
                                    items={Object.values(SubplotLimitDirection).map((val: SubplotLimitDirection) => {
                                        return { value: val, label: SubplotLimitDirectionEnumToStringMapping[val] };
                                    })}
                                    value={subplotLimitDirection}
                                    onValueChange={handleSubplotLimitDirectionChange}
                                />
                            </div>
                            <div className="min-w-0 flex-1">
                                <NumberInput
                                    value={immediateSubplotMaxDirectionElements}
                                    disabled={subplotLimitDirection === SubplotLimitDirection.NONE}
                                    min={1}
                                    max={12}
                                    onValueChange={setImmediateSubplotMaxDirectionElements}
                                />
                            </div>
                        </div>
                    </Setting.Field>
                    <Setting.Field label="Group by">
                        <RadioCompositions.GroupWithLabels
                            value={groupBy}
                            options={Object.values(GroupBy).map((val: GroupBy) => {
                                return { value: val, label: GroupByEnumToStringMapping[val] };
                            })}
                            onValueChange={(value) => handleGroupByChange(value)}
                            layout="horizontal"
                            size="small"
                        />
                    </Setting.Field>
                    <Setting.Field label="Visualization mode" stacked>
                        <RadioCompositions.GroupWithLabels
                            value={visualizationMode}
                            options={Object.values(VisualizationMode).map((val: VisualizationMode) => {
                                return { value: val, label: VisualizationModeEnumToStringMapping[val] };
                            })}
                            onValueChange={(value) => handleVisualizationModeChange(value)}
                            size="small"
                        />
                    </Setting.Field>
                    <Hidden hidden={visualizationMode === VisualizationMode.INDIVIDUAL_REALIZATIONS}>
                        <Setting.Field label="Statistic options" stacked>
                            <>{makeStatisticCheckboxes()}</>
                        </Setting.Field>
                    </Hidden>
                    <Hidden hidden={visualizationMode !== VisualizationMode.INDIVIDUAL_REALIZATIONS}>
                        <Setting.Field
                            label="Color realizations by parameter"
                            stacked
                            annotations={parameterIdentStringAnnotations}
                        >
                            <div className="gap-y-xs flex flex-col">
                                <SwitchCompositions.WithLabel
                                    label="Enable"
                                    checked={colorRealizationsByParameter}
                                    onCheckedChange={setColorRealizationsByParameter}
                                    size="small"
                                />
                                <ParameterListFilter
                                    parameters={numericAndNonConstantParametersUnion}
                                    initialFilters={["Continuous", "Nonconstant"]}
                                    onChange={handleParameterListFilterChange}
                                    disabled={!colorRealizationsByParameter}
                                />
                                <Select
                                    options={filteredParameterIdentList.map((elm) => ({
                                        value: elm.toString(),
                                        label: elm.groupName ? `${elm.groupName}:${elm.name}` : elm.name,
                                    }))}
                                    size={6}
                                    value={
                                        selectedParameterIdentStr.value ? [selectedParameterIdentStr.value] : undefined
                                    }
                                    onValueChange={handleColorByParameterChange}
                                    disabled={!colorRealizationsByParameter}
                                />
                            </div>
                        </Setting.Field>
                    </Hidden>
                </Setting.Section>
                <Setting.Section title="Data channel">
                    <Setting.Field
                        infoAnnotation={
                            !showTimestampMarker && !effectiveTimestamp.isDashboardControlled
                                ? "Enable the marker to select a new timestamp in plot."
                                : undefined
                        }
                    >
                        <SwitchCompositions.WithLabel
                            label="Show timestamp marker in plot"
                            checked={showTimestampMarker}
                            onCheckedChange={setShowTimestampMarker}
                            size="small"
                        />
                    </Setting.Field>
                    <DashboardControlledSetting
                        label="Selected timestamp"
                        value={effectiveTimestamp.value}
                        isValueValidHere={effectiveTimestamp.isValidInContext}
                        controlledBy={TIME_DASHBOARD_SETTING}
                        isControlled={effectiveTimestamp.isDashboardControlled}
                    >
                        {function renderTimestampField(label, wrapSetting) {
                            return (
                                <Setting.Field
                                    label={label}
                                    contentClassName="flex"
                                    annotations={timestampAnnotations}
                                    help={{
                                        content: effectiveTimestamp.isDashboardControlled
                                            ? "The timestamp is controlled by the dashboard Time setting (read-only). Remove the dashboard setting to select a timestamp in the plot."
                                            : "The timestamp currently active in the view, from a click in the plot. Enable the marker and click in the plot to select a new one.",
                                    }}
                                >
                                    {wrapSetting(
                                        <span
                                            className={resolveClassNames("text-sm", {
                                                italic: effectiveTimestamp.value === null,
                                            })}
                                        >
                                            {effectiveTimestamp.value === null
                                                ? "None"
                                                : timestampUtcMsToCompactIsoString(effectiveTimestamp.value)}
                                        </span>,
                                    )}
                                </Setting.Field>
                            );
                        }}
                    </DashboardControlledSetting>
                </Setting.Section>
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
