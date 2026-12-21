import React from "react";

import { WellCompletionsPlot } from "@webviz/well-completions-plot";

import type { ModuleViewProps } from "@framework/Module";
import { useViewStatusWriter } from "@framework/StatusWriter";
import { Banner } from "@lib/components/Banner";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";

import type { Interfaces } from "./interfaces";
import { DataLoadingStatus } from "./typesAndEnums";

export const View = ({ viewContext }: ModuleViewProps<Interfaces>) => {
    const wellCompletionsPlotId = React.useId();
    const statusWriter = useViewStatusWriter(viewContext);

    const plotData = viewContext.useSettingsToViewInterfaceValue("plotData");
    const sortedCompletionDates = viewContext.useSettingsToViewInterfaceValue("sortedCompletionDates");
    const dataLoadingStatus = viewContext.useSettingsToViewInterfaceValue("dataLoadingStatus");

    const isLoading = dataLoadingStatus === DataLoadingStatus.LOADING;
    statusWriter.setLoading(isLoading);

    let infoMessage: string | undefined;
    let errorMessage: string | undefined;
    if (!plotData && !isLoading) {
        infoMessage = "No data to visualize - see the settings.";
    }
    if (!plotData && dataLoadingStatus === DataLoadingStatus.ERROR) {
        errorMessage = "Error loading well completions data";
    }

    return (
        <div className="flex h-full w-full flex-col">
            <Banner tone="warning" layoutClassName="text-center">
                Zones/Layers are out of order in visualization while waiting for relevant metadata in SUMO
            </Banner>
            <ContentMessageWrapper
                className="min-h-0 grow"
                infoMessage={infoMessage}
                errorMessage={errorMessage}
                blocking={isLoading}
            >
                {plotData && (
                    <WellCompletionsPlot
                        id={wellCompletionsPlotId}
                        sortedCompletionDates={sortedCompletionDates || []}
                        plotData={plotData}
                    />
                )}
            </ContentMessageWrapper>
        </div>
    );
};
