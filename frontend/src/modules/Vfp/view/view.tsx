import React from "react";

import type { ModuleViewProps } from "@framework/Module";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";

import type { Interfaces } from "../interfaces";

import { usePlotBuilder } from "./hooks/useVfpPlotBuilder";

export function View({ viewContext, workbenchSettings }: ModuleViewProps<Interfaces>) {
    const { tableDataStatus, tablesStatus } = viewContext.useSettingsToViewInterfaceValue(
        "tableDataAccessorWithStatusFlags",
    );

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const vfpPlotData = usePlotBuilder(viewContext, workbenchSettings, wrapperDivSize);

    const isFetching = tableDataStatus.isFetching || tablesStatus.isFetching;

    let infoMessage: string | undefined;
    let errorMessage: string | undefined;

    // While fetching, the wrapper's blocking overlay covers the not yet available content instead
    if (!isFetching && vfpPlotData === null) {
        infoMessage = "Select valid data to display - see the settings.";
    }
    if (tableDataStatus.isError || tablesStatus.isError) {
        const source = tableDataStatus.isError ? "data" : "numbers";
        errorMessage = `Error when loading VFP table ${source}. See the log for details.`;
    }

    const plot = vfpPlotData ? <Plot layout={vfpPlotData.layout} data={vfpPlotData.data} /> : null;

    return (
        <div ref={wrapperDivRef} className="h-full w-full">
            <ContentMessageWrapper blocking={isFetching} infoMessage={infoMessage} errorMessage={errorMessage}>
                {plot}
            </ContentMessageWrapper>
        </div>
    );
}
