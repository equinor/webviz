import React from "react";

import { useAtom, useAtomValue } from "jotai";
import { isEqual } from "lodash-es";

import { Frequency_api } from "@api";
import { EnsembleDropdown } from "@framework/components/EnsembleDropdown";
import { DashboardControlledSetting } from "@framework/DashboardSettings/components/DashboardControlledSetting";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { ModuleSettingsProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { SyncSettingKey, useRefStableSyncSettingsHelper } from "@framework/SyncSettings";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";
import { useEnsembleRealizationFilterFunc, useEnsembleSet } from "@framework/WorkbenchSession";
import { CheckboxCompositions } from "@lib/components/Checkbox/compositions";
import { Combobox } from "@lib/components/Combobox/combobox";
import { Select } from "@lib/components/Select";
import { Setting, type SettingAnnotation } from "@lib/components/Setting";
import type { SmartNodeSelectorSelection } from "@lib/components/SmartNodeSelector";
import { SwitchCompositions } from "@lib/components/Switch/compositions";
import { resolveClassNames } from "@lib/utils/resolveClassNames";
import { VectorSelector } from "@modules/_shared/components/VectorSelector";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";

import type { Interfaces } from "../interfaces";
import { FrequencyEnumToStringMapping } from "../typesAndEnums";

import {
    resamplingFrequencyAtom,
    showHistoricalAtom,
    showRealizationsAtom,
    showStatisticsAtom,
    showTimestampMarkerAtom,
} from "./atoms/baseAtoms";
import { availableSensitivityNamesAtom, vectorSelectorDataAtom } from "./atoms/derivedAtoms";
import {
    selectedRegularEnsembleIdentAtom,
    selectedSensitivityNamesAtom,
    selectedVectorNameAndTagAtom,
} from "./atoms/persistableFixableAtoms";
import { vectorListQueryAtom } from "./atoms/queryAtoms";
import { useMakeSettingsStatusWriterMessages } from "./hooks/useMakeSettingsStatusWriterMessages";

export function Settings(props: ModuleSettingsProps<Interfaces>) {
    const ensembleSet = useEnsembleSet(props.workbenchSession);

    const { handlePanelAnnotationsChange } = useMakeSettingsStatusWriterMessages(props.settingsContext);
    const effectiveTimestamp = props.settingsContext.useViewToSettingsInterfaceValue("effectiveTimestampUtcMs");

    const [selectedRegularEnsembleIdent, setSelectedRegularEnsembleIdent] = useAtom(selectedRegularEnsembleIdentAtom);
    const [selectedSensitivityNames, setSelectedSensitivityNamesAtom] = useAtom(selectedSensitivityNamesAtom);
    const [selectedVectorNameAndTag, setSelectedVectorNameAndTag] = useAtom(selectedVectorNameAndTagAtom);

    const vectorListQuery = useAtomValue(vectorListQueryAtom);
    const availableSensitivityNames = useAtomValue(availableSensitivityNamesAtom);
    const vectorSelectorData = useAtomValue(vectorSelectorDataAtom);

    const [resampleFrequency, setResamplingFrequency] = useAtom(resamplingFrequencyAtom);
    const [showStatistics, setShowStatistics] = useAtom(showStatisticsAtom);
    const [showRealizations, setShowRealizations] = useAtom(showRealizationsAtom);
    const [showHistorical, setShowHistorical] = useAtom(showHistoricalAtom);
    const [showTimestampMarker, setShowTimestampMarker] = useAtom(showTimestampMarkerAtom);

    const syncHelper = useRefStableSyncSettingsHelper({
        syncSettingsService: props.syncSettingsService,
        moduleContext: props.settingsContext,
    });
    const syncedValueEnsembles = syncHelper.useValue(SyncSettingKey.ENSEMBLE, "global.syncValue.ensembles");
    const syncedValueSummaryVector = syncHelper.useValue(SyncSettingKey.TIME_SERIES, "global.syncValue.timeSeries");
    const [prevSyncedEnsembleIdents, setPrevSyncedEnsembleIdents] = React.useState<RegularEnsembleIdent[] | null>(null);
    const [prevSyncedSummaryVector, setPrevSyncedSummaryVector] = React.useState<{ vectorName: string } | null>(null);

    // Write synced values explicitly - the selected atoms no longer fix up to them on their own
    if (!isEqual(syncedValueEnsembles, prevSyncedEnsembleIdents)) {
        setPrevSyncedEnsembleIdents(syncedValueEnsembles);
        // Only switch when the current ensemble isn't synced - switching unnecessarily could leave the retained vector
        // or sensitivity selections invalid
        const currentEnsembleIdent = selectedRegularEnsembleIdent.value;
        const isCurrentEnsembleSynced =
            currentEnsembleIdent !== null && syncedValueEnsembles?.some((ident) => ident.equals(currentEnsembleIdent));
        if (syncedValueEnsembles && syncedValueEnsembles.length > 0 && !isCurrentEnsembleSynced) {
            setSelectedRegularEnsembleIdent(syncedValueEnsembles[0]);
        }
    }
    if (!isEqual(syncedValueSummaryVector, prevSyncedSummaryVector)) {
        setPrevSyncedSummaryVector(syncedValueSummaryVector);
        if (syncedValueSummaryVector) {
            setSelectedVectorNameAndTag({
                name: syncedValueSummaryVector.vectorName,
                tag: syncedValueSummaryVector.vectorName,
            });
        }
    }

    function handleEnsembleSelectionChange(newEnsembleIdent: RegularEnsembleIdent | null) {
        setSelectedRegularEnsembleIdent(newEnsembleIdent);
        if (newEnsembleIdent) {
            syncHelper.publishValue(SyncSettingKey.ENSEMBLE, "global.syncValue.ensembles", [newEnsembleIdent]);
        }
    }

    const handleVectorSelectChange = React.useCallback(
        function handleVectorSelectChange(selection: SmartNodeSelectorSelection) {
            // vectorSelectorData is null when still loading
            if (!vectorSelectorData) {
                return;
            }
            const userSelectedVectorName = selection.selectedNodes[0] ?? null;
            const userSelectedVectorTag = selection.selectedTags[0]?.text ?? null;

            // When the available vectors change (e.g. for another ensemble), the selector reports the same tag without
            // a vector once it no longer resolves. That is no user change - keep the retained value (with its name and
            // source) instead of replacing it, so it is reported as invalid rather than lost.
            if (
                userSelectedVectorName === null &&
                userSelectedVectorTag !== null &&
                userSelectedVectorTag === selectedVectorNameAndTag.value?.tag
            ) {
                return;
            }

            setSelectedVectorNameAndTag({ name: userSelectedVectorName, tag: userSelectedVectorTag });
        },
        [vectorSelectorData, selectedVectorNameAndTag.value?.tag, setSelectedVectorNameAndTag],
    );

    const selectedRegularEnsembleIdentAnnotations = useMakePersistableFixableAtomAnnotations(
        selectedRegularEnsembleIdentAtom,
    );
    const selectedVectorNameAndTagAnnotations = useMakePersistableFixableAtomAnnotations(selectedVectorNameAndTagAtom);
    const selectedSensitivityNamesAnnotations = useMakePersistableFixableAtomAnnotations(selectedSensitivityNamesAtom);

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
                    <Setting.Field label="Ensemble" annotations={selectedRegularEnsembleIdentAnnotations}>
                        <EnsembleDropdown
                            ensembles={ensembleSet.getRegularEnsembleArray()}
                            value={selectedRegularEnsembleIdent.value}
                            ensembleRealizationFilterFunction={useEnsembleRealizationFilterFunc(props.workbenchSession)}
                            onValueChange={handleEnsembleSelectionChange}
                        />
                    </Setting.Field>
                    <Setting.Field
                        label="Vector"
                        annotations={selectedVectorNameAndTagAnnotations}
                        loadingOverlay={vectorListQuery.isFetching}
                        errorOverlay={
                            vectorListQuery.isError ? "Error loading available vectors. See details in log." : undefined
                        }
                    >
                        <VectorSelector
                            data={vectorSelectorData ?? []}
                            selectedTags={
                                selectedVectorNameAndTag.value?.tag ? [selectedVectorNameAndTag.value.tag] : []
                            }
                            placeholder="Add new vector..."
                            maxNumSelectedNodes={1}
                            numSecondsUntilSuggestionsAreShown={0.5}
                            lineBreakAfterTag={true}
                            onValueChange={handleVectorSelectChange}
                        />
                    </Setting.Field>
                    <Setting.Field label="Frequency">
                        <Combobox
                            value={resampleFrequency}
                            onValueChange={setResamplingFrequency}
                            items={[
                                { value: null, label: "None (raw)" },
                                ...Object.values(Frequency_api).map((val: Frequency_api) => {
                                    return { value: val, label: FrequencyEnumToStringMapping[val] };
                                }),
                            ]}
                        />
                    </Setting.Field>
                </Setting.Section>
                <Setting.Section title="Plot" defaultOpen>
                    <Setting.Field label="Visualization" stacked>
                        <CheckboxCompositions.WithLabel
                            label="Mean over realizations"
                            checked={showStatistics}
                            onCheckedChange={setShowStatistics}
                        />
                        <CheckboxCompositions.WithLabel
                            label="Individual realizations"
                            checked={showRealizations}
                            onCheckedChange={setShowRealizations}
                        />
                        <CheckboxCompositions.WithLabel
                            label="Show historical"
                            checked={showHistorical}
                            onCheckedChange={setShowHistorical}
                        />
                    </Setting.Field>
                    <Setting.Field label="Sensitivity filter" annotations={selectedSensitivityNamesAnnotations} stacked>
                        <Select
                            value={selectedSensitivityNames.value ?? []}
                            onValueChange={setSelectedSensitivityNamesAtom}
                            options={availableSensitivityNames.map((name) => ({
                                value: name,
                                label: name,
                            }))}
                            filter
                            size={10}
                            multiple
                            showQuickSelectButtons
                        />
                    </Setting.Field>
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
