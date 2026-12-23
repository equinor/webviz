import React from "react";

import { useAtom, useSetAtom } from "jotai";

import type { ModuleSettingsProps } from "@framework/Module";
import { SyncSettingKey, useRefStableSyncSettingsHelper } from "@framework/SyncSettings";
import { KeyKind } from "@framework/types/dataChannnel";
import { CheckboxCompositions } from "@lib/components/Checkbox/compositions";
import { Combobox } from "@lib/components/Combobox";
import { Select } from "@lib/components/Select";
import { Setting } from "@lib/components/Setting";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import { useSyncSetting } from "@modules/_shared/hooks/useSyncSetting";

import type { Interfaces } from "../interfaces";
import { PlotType } from "../typesAndEnums";

import { plotTypeAtom, receivedChannelAtom, showTrendlineAtom } from "./atoms/baseAtoms";
import { availableParameterIdentsAtom } from "./atoms/derivedAtoms";
import { parameterIdentStringAtom } from "./atoms/persistedAtoms";
import { useMakeSettingsStatusWriterMessages } from "./hooks/useMakeSettingsStatusWriterMessages";

const plotTypes = [{ value: PlotType.ParameterResponseCrossPlot, label: "Parameter correlation" }];

//-----------------------------------------------------------------------------------------------------------
export function Settings(props: ModuleSettingsProps<Interfaces>) {
    const { handlePanelAnnotationsChange } = useMakeSettingsStatusWriterMessages(props.settingsContext);
    const [plotType, setPlotType] = useAtom(plotTypeAtom);
    const [parameterIdentString, setParameterIdentString] = useAtom(parameterIdentStringAtom);
    const [showTrendline, setShowTrendline] = useAtom(showTrendlineAtom);
    const setReceivedChannel = useSetAtom(receivedChannelAtom);
    const [availableParameterIdents] = useAtom(availableParameterIdentsAtom);
    // While blocked, there are just no parameters yet (no channel data) - the view explains that, so no note here
    const parameterIdentStringAnnotations = useMakePersistableFixableAtomAnnotations(parameterIdentStringAtom);
    const parameterAnnotations = parameterIdentString.isBlocked ? undefined : parameterIdentStringAnnotations;
    const syncHelper = useRefStableSyncSettingsHelper({
        syncSettingsService: props.syncSettingsService,
        moduleContext: props.settingsContext,
    });
    const globalSyncedParameter = syncHelper.useValue(SyncSettingKey.PARAMETER, "global.syncValue.parameter");

    // Need to get the ensemble idents from the channel to get relevant parameters
    const receiverResponse = props.settingsContext.useChannelReceiver({
        receiverIdString: "channelResponse",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });
    React.useEffect(
        () => {
            setReceivedChannel(receiverResponse);
        }, // We only want to listen to revision number changes, but we need the whole channel response to set it
        // eslint-disable-next-line @eslint-react/exhaustive-deps
        [receiverResponse.revisionNumber, setReceivedChannel],
    );

    // Check if the parameterIdentString/globalSyncedParameter is valid
    // If not, set it to the first valid parameterIdent

    useSyncSetting({
        syncSettingsService: props.syncSettingsService,
        moduleContext: props.settingsContext,
        syncSettingKey: SyncSettingKey.PARAMETER,
        topic: "global.syncValue.parameter",
        value: parameterIdentString.value,
        setValue: setParameterIdentString,
    });

    function handleParameterChanged(value: string[]) {
        const selectedValue = value.length > 0 ? value[0] : null;
        setParameterIdentString(selectedValue);
        if (selectedValue && selectedValue !== globalSyncedParameter) {
            syncHelper.publishValue(SyncSettingKey.PARAMETER, "global.syncValue.parameter", selectedValue);
        }
    }
    const parameterOptions = availableParameterIdents.map((parameterIdent) => ({
        value: parameterIdent.toString(),
        label: `${parameterIdent.name} (${parameterIdent.groupName})`,
    }));

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
                <Setting.Section title="Plot settings" defaultOpen>
                    <Setting.Field label="Plot type">
                        <Combobox<PlotType>
                            items={plotTypes}
                            value={plotType}
                            onValueChange={(v) => v && setPlotType(v)}
                        />
                    </Setting.Field>
                    <Setting.Field>
                        <CheckboxCompositions.WithLabel
                            label="Show trendline"
                            checked={showTrendline}
                            onCheckedChange={setShowTrendline}
                            size="small"
                        />
                    </Setting.Field>
                </Setting.Section>
                <Setting.Section title="Parameter selection" defaultOpen>
                    <Setting.Field label="Parameter" annotations={parameterAnnotations} stacked>
                        <Select
                            value={parameterIdentString.value ? [parameterIdentString.value] : []}
                            onValueChange={handleParameterChanged}
                            options={parameterOptions}
                            multiple={false}
                            size={20}
                            filter
                        />
                    </Setting.Field>
                </Setting.Section>
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
