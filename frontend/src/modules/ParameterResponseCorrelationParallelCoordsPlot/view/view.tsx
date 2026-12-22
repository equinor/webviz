import React from "react";

import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { KeyKind } from "@framework/types/dataChannnel";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { getVaryingNumericParameters } from "@modules/_shared/parameterUtils";
import type { ResponseData } from "@modules/_shared/rankParameter";
import { createRankedParameterCorrelations, getRankedParameterData } from "@modules/_shared/rankParameter";

import type { Interfaces } from "../interfaces";

import { ParallelCoordinatesFigure } from "./utils/parallelCoordinatesFigure";

type ContentMessages = {
    error?: string;
    warning?: string;
    actionRequired?: string;
};

export function View({ viewContext, workbenchSession }: ModuleViewProps<Interfaces>) {
    const numParams = viewContext.useSettingsToViewInterfaceValue("numParams");
    const corrCutOff = viewContext.useSettingsToViewInterfaceValue("corrCutOff");
    const ensembleSet = workbenchSession.getEnsembleSet();

    const statusWriter = useStatusWriter(viewContext);

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const receiverResponse = viewContext.useChannelReceiver({
        receiverIdString: "channelResponse",
        expectedKindsOfKeys: [KeyKind.REALIZATION],
    });

    statusWriter.setLoading(receiverResponse.isPending);

    const { contentMessages, responseData, rankedParametersData } = React.useMemo(
        function prepareData() {
            const contentMessages: ContentMessages = {};
            let responseData: ResponseData | null = null;
            let rankedParametersData: ReturnType<typeof getRankedParameterData> | null = null;

            const channel = receiverResponse.channel;
            if (!channel) {
                contentMessages.actionRequired =
                    "Data channel required for use. Add a main module to the workbench and use the data channels icon to connect the Response channel.";
                return { contentMessages, responseData, rankedParametersData };
            }
            if (channel.contents.length === 0) {
                contentMessages.warning = `No data on ${receiverResponse.displayName}`;
                return { contentMessages, responseData, rankedParametersData };
            }
            if (channel.contents.length > 1) {
                contentMessages.warning =
                    "Only one response is supported. Please select a single response in the connected module.";
                return { contentMessages, responseData, rankedParametersData };
            }

            const responseChannelData = channel.contents[0];
            const ensemble = ensembleSet.findEnsembleByIdentString(responseChannelData.metaData.ensembleIdentString);
            if (!ensemble) {
                contentMessages.error =
                    "Invalid ensemble detected in the data channel. Unable to compute parameter correlations.";
                return { contentMessages, responseData, rankedParametersData };
            }
            const parameters = getVaryingNumericParameters(ensemble);
            if (!parameters) {
                contentMessages.warning = "No varying numeric parameters found in ensemble";
                return { contentMessages, responseData, rankedParametersData };
            }

            responseData = {
                realizations: responseChannelData.dataArray.map((dataPoint) => dataPoint.key as number),
                values: responseChannelData.dataArray.map((dataPoint) => dataPoint.value as number),
                displayName: responseChannelData.displayName,
            };
            const rankedParameterCorrelations = createRankedParameterCorrelations(
                parameters,
                responseData,
                numParams,
                corrCutOff,
            );
            rankedParametersData = getRankedParameterData(rankedParameterCorrelations, parameters);

            return { contentMessages, responseData, rankedParametersData };
        },
        // The channel object is recreated every render, so the revision number tracks changes to its data
        // eslint-disable-next-line @eslint-react/exhaustive-deps
        [receiverResponse.revisionNumber, receiverResponse.displayName, ensembleSet, numParams, corrCutOff],
    );

    if (contentMessages.error) {
        statusWriter.addError(contentMessages.error, { log: true });
    }

    // Only the figure depends on the size, so resizing doesn't compute the correlations again
    const content = React.useMemo(
        function makeContent() {
            if (!responseData || !rankedParametersData) {
                return null;
            }
            const figure = new ParallelCoordinatesFigure(wrapperDivSize);
            figure.addPlot(responseData, rankedParametersData, {});
            return <Plot data={figure.makePlotData()} layout={figure.makePlotLayout()} />;
        },
        [responseData, rankedParametersData, wrapperDivSize],
    );

    return (
        <div className="h-full w-full" ref={wrapperDivRef}>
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
