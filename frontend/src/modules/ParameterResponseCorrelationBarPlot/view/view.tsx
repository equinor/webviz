import React from "react";

import type { PlotDatum, PlotMouseEvent } from "plotly.js";

import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { SyncSettingKey } from "@framework/SyncSettings";
import { KeyKind } from "@framework/types/dataChannnel";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { useSyncSetting } from "@modules/_shared/hooks/useSyncSetting";
import { getVaryingNumericParameters } from "@modules/_shared/parameterUtils";
import type { ResponseData } from "@modules/_shared/rankParameter";
import { createRankedParameterCorrelations } from "@modules/_shared/rankParameter";

import type { Interfaces } from "../interfaces";

import { ParameterCorrelationFigure } from "./utils/parameterCorrelationFigure";

const MAX_NUM_PLOTS = 12;

type ContentMessages = {
    error?: string;
    warning?: string;
    actionRequired?: string;
};

type CorrelationSubplot = {
    rankedParameters: ReturnType<typeof createRankedParameterCorrelations>;
    title: string;
    color: string | undefined;
};

export function View(props: ModuleViewProps<Interfaces>) {
    const [localParameterString, setLocalParameterString] = React.useState<string | null>(null);

    useSyncSetting({
        syncSettingsService: props.syncSettingsService,
        moduleContext: props.viewContext,
        syncSettingKey: SyncSettingKey.PARAMETER,
        topic: "global.syncValue.parameter",
        value: localParameterString,
        setValue: setLocalParameterString,
    });

    const handleClickInChart = React.useCallback(function handleClickInChart(e: PlotMouseEvent) {
        const clickedPoint: PlotDatum = e.points[0];
        if (!clickedPoint) {
            return;
        }
        const newParameterString = clickedPoint.customdata as string;
        setLocalParameterString(newParameterString);
    }, []);

    const numParams = props.viewContext.useSettingsToViewInterfaceValue("numParams");
    const corrCutOff = props.viewContext.useSettingsToViewInterfaceValue("corrCutOff");
    const showLabels = props.viewContext.useSettingsToViewInterfaceValue("showLabels");
    const ensembleSet = props.workbenchSession.getEnsembleSet();

    const statusWriter = useStatusWriter(props.viewContext);

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const receiverResponse = props.viewContext.useChannelReceiver({
        receiverIdString: "channelResponse",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });

    statusWriter.setLoading(receiverResponse.isPending);

    const { contentMessages, subplots, skippedChannelNames } = React.useMemo(
        function prepareSubplots() {
            const contentMessages: ContentMessages = {};
            const subplots: CorrelationSubplot[] = [];
            const skippedChannelNames: string[] = [];
            const channel = receiverResponse.channel;
            if (!channel) {
                contentMessages.actionRequired =
                    "Data channel required for use. Add a main module to the workbench and use the data channels icon to connect the Response channel.";
                return { contentMessages, subplots, skippedChannelNames };
            }
            if (channel.contents.length === 0) {
                contentMessages.warning = `No data on ${receiverResponse.displayName}`;
                return { contentMessages, subplots, skippedChannelNames };
            }
            if (channel.contents.length > MAX_NUM_PLOTS) {
                contentMessages.warning = `Too many plots to display. Due to performance limitations, the number of plots is limited to ${MAX_NUM_PLOTS}.`;
                return { contentMessages, subplots, skippedChannelNames };
            }

            for (const responseChannelData of channel.contents) {
                const ensemble = ensembleSet.findEnsembleByIdentString(
                    responseChannelData.metaData.ensembleIdentString,
                );
                if (!ensemble) {
                    contentMessages.error =
                        "Invalid ensemble detected in the data channel. Unable to compute parameter correlations.";
                    return { contentMessages, subplots: [], skippedChannelNames: [] };
                }

                const numericParameters = getVaryingNumericParameters(ensemble);
                if (!numericParameters) {
                    skippedChannelNames.push(
                        responseChannelData.metaData.displayString ?? responseChannelData.displayName,
                    );
                    continue;
                }
                const responseData: ResponseData = {
                    realizations: responseChannelData.dataArray.map((dataPoint) => dataPoint.key as number),
                    values: responseChannelData.dataArray.map((dataPoint) => dataPoint.value as number),
                    displayName: responseChannelData.displayName,
                };

                subplots.push({
                    rankedParameters: createRankedParameterCorrelations(
                        numericParameters,
                        responseData,
                        numParams,
                        corrCutOff,
                    ),
                    title: responseChannelData.metaData.displayString ?? "",
                    color: responseChannelData.metaData.preferredColor,
                });
            }
            if (subplots.length === 0) {
                contentMessages.warning =
                    "No parameter correlations to show: none of the received data has varying numeric parameters.";
                return { contentMessages, subplots, skippedChannelNames: [] };
            }
            return { contentMessages, subplots, skippedChannelNames };
        },
        // The channel object is recreated every render, so the revision number tracks changes to its data
        // eslint-disable-next-line @eslint-react/exhaustive-deps
        [receiverResponse.revisionNumber, receiverResponse.displayName, ensembleSet, numParams, corrCutOff],
    );

    if (contentMessages.error) {
        statusWriter.addError(contentMessages.error, { log: true });
    }
    if (skippedChannelNames.length > 0) {
        statusWriter.addWarning(
            `Data without varying numeric parameters is not shown: ${skippedChannelNames.join(", ")}`,
            { log: true },
        );
    }

    // Only the figure depends on the size, selected parameter and labels, so they don't prepare the data again
    const content = React.useMemo(
        function makeContent() {
            if (subplots.length === 0) {
                return null;
            }

            const numCols = Math.floor(Math.sqrt(subplots.length));
            const numRows = Math.ceil(subplots.length / numCols);
            const figure = new ParameterCorrelationFigure(wrapperDivSize, numCols, numRows, showLabels);

            subplots.forEach((subplot, index) => {
                figure.addCorrelationTrace(
                    subplot.rankedParameters,
                    localParameterString,
                    Math.floor(index / numCols) + 1,
                    (index % numCols) + 1,
                    index,
                    subplot.title,
                    subplot.color,
                );
            });

            return <Plot data={figure.makePlotData()} layout={figure.makePlotLayout()} onClick={handleClickInChart} />;
        },
        [subplots, wrapperDivSize, showLabels, localParameterString, handleClickInChart],
    );

    // "overflow-hidden" in order to avoid flickering when zooming in browser (chrome)
    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <ContentMessageWrapper
                errorMessage={contentMessages.error}
                actionRequiredMessage={contentMessages.actionRequired}
                warningMessage={contentMessages.warning}
            >
                {content}
            </ContentMessageWrapper>
        </div>
    );
}
