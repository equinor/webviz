import React from "react";

import { useDashboardSettingValue } from "@framework/DashboardSettings/adapters/react";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import type { Parameter } from "@framework/EnsembleParameters";
import { ParameterIdent } from "@framework/EnsembleParameters";
import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { KeyKind } from "@framework/types/dataChannnel";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { isVaryingNumericParameter } from "@modules/_shared/parameterUtils";

import type { Interfaces } from "../interfaces";
import { PlotType } from "../typesAndEnums";

import type { scatterPlotParameterResponseData } from "./utils/scatterPlotParameterResponseFigure";
import { ScatterPlotParameterResponseFigure } from "./utils/scatterPlotParameterResponseFigure";

const MAX_NUM_PLOTS = 12;

type ContentMessages = {
    error?: string;
    warning?: string;
    actionRequired?: string;
};

export function View({ viewContext, workbenchSession, dashboardSettingsService }: ModuleViewProps<Interfaces>) {
    const plotType = viewContext.useSettingsToViewInterfaceValue("plotType");
    const parameterIdentString = viewContext.useSettingsToViewInterfaceValue("parameterIdentString");
    const showTrendline = viewContext.useSettingsToViewInterfaceValue("showTrendline");
    const highlightedRealization =
        useDashboardSettingValue(dashboardSettingsService, REALIZATION_DASHBOARD_SETTING) ?? null;

    const ensembleSet = workbenchSession.getEnsembleSet();
    const statusWriter = useStatusWriter(viewContext);

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const receiverResponse = viewContext.useChannelReceiver({
        receiverIdString: "channelResponse",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });

    statusWriter.setLoading(receiverResponse.isPending);

    const { contentMessages, subplots } = React.useMemo(
        function prepareSubplots() {
            const contentMessages: ContentMessages = {};
            const subplots: { data: scatterPlotParameterResponseData; title: string }[] = [];
            const channel = receiverResponse.channel;
            if (!channel) {
                contentMessages.actionRequired =
                    "Data channel required for use. Add a main module to the workbench and use the data channels icon to connect the Response channel.";
                return { contentMessages, subplots };
            }
            const channelContents = channel.contents;
            if (channelContents.length === 0) {
                contentMessages.warning = `No data on ${receiverResponse.displayName}`;
                return { contentMessages, subplots };
            }
            if (channelContents.length > MAX_NUM_PLOTS) {
                contentMessages.warning = `Too many plots to display. Due to performance limitations, the number of plots is limited to ${MAX_NUM_PLOTS}.`;
                return { contentMessages, subplots };
            }

            const parameterIdent = ParameterIdent.fromString(parameterIdentString ?? "");

            // Create a lookup map for ensemble parameters
            const ensembleParametersMap = new Map<string, Parameter>();
            let isParameterMissing = false;
            let isParameterNotVarying = false;
            for (const content of channelContents) {
                const ensembleIdentString = content.metaData.ensembleIdentString;
                const ensemble = ensembleSet.findEnsembleByIdentString(ensembleIdentString);
                if (!ensemble) {
                    contentMessages.error =
                        "Invalid ensemble detected in the data channel. Unable to compute parameter correlations.";
                    return { contentMessages, subplots };
                }
                const parameter = ensemble.getParameters().findParameter(parameterIdent);
                if (!parameter) {
                    isParameterMissing = true;
                    continue;
                }
                if (!isVaryingNumericParameter(parameter)) {
                    isParameterNotVarying = true;
                    continue;
                }
                ensembleParametersMap.set(ensembleIdentString, parameter);
            }

            if (isParameterMissing) {
                contentMessages.actionRequired = "Parameter not found. Please select a parameter to plot.";
                return { contentMessages, subplots };
            }
            if (isParameterNotVarying) {
                contentMessages.actionRequired = "Please select a varying numeric parameter to plot.";
                return { contentMessages, subplots };
            }
            if (ensembleParametersMap.size === 0) {
                contentMessages.actionRequired = "Parameter not found. Please select a parameter to plot.";
                return { contentMessages, subplots };
            }

            for (const responseChannelData of channelContents) {
                const parameterData = ensembleParametersMap.get(responseChannelData.metaData.ensembleIdentString);
                if (!parameterData) {
                    continue;
                }

                const responseValueMap = new Map<number, number>(
                    responseChannelData.dataArray.map((dataPoint) => [
                        dataPoint.key as number,
                        dataPoint.value as number,
                    ]),
                );

                const responseValues: number[] = [];
                const parameterValues: number[] = [];
                const realizationValues: number[] = [];

                parameterData.realizations.forEach((realization, index) => {
                    const parameterValue = parameterData.values[index];
                    const responseValue = responseValueMap.get(realization);

                    if (responseValue !== undefined && typeof parameterValue === "number") {
                        responseValues.push(responseValue);
                        parameterValues.push(parameterValue);
                        realizationValues.push(realization);
                    }
                });

                subplots.push({
                    data: {
                        responseValues,
                        parameterValues,
                        realizationValues,
                        parameterName: parameterData.name,
                        responseName: responseChannelData.displayName,
                        color: responseChannelData.metaData.preferredColor ?? "#000000",
                    },
                    title: `${parameterIdent.name} / <b>${responseChannelData.metaData.displayString}</b>`,
                });
            }
            return { contentMessages, subplots };
        },
        // The channel object is recreated every render, so the revision number tracks changes to its data
        // eslint-disable-next-line @eslint-react/exhaustive-deps
        [receiverResponse.revisionNumber, receiverResponse.displayName, ensembleSet, parameterIdentString],
    );

    // Only the figure depends on the size, so resizing doesn't prepare the data again
    const content = React.useMemo(
        function makeContent() {
            if (plotType !== PlotType.ParameterResponseCrossPlot || subplots.length === 0) {
                return null;
            }

            const numCols = Math.floor(Math.sqrt(subplots.length));
            const numRows = Math.ceil(subplots.length / numCols);
            const figure = new ScatterPlotParameterResponseFigure(wrapperDivSize, numCols, numRows, showTrendline);

            subplots.forEach((subplot, index) => {
                figure.addSubplot(
                    subplot.data,
                    Math.floor(index / numCols) + 1,
                    (index % numCols) + 1,
                    index + 1,
                    subplot.title,
                    highlightedRealization,
                );
            });

            return <Plot data={figure.makePlotData()} layout={figure.makePlotLayout()} />;
        },
        [subplots, plotType, showTrendline, highlightedRealization, wrapperDivSize],
    );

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
