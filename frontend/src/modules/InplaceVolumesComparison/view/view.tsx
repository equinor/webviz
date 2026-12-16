import React from "react";

import { useAtomValue } from "jotai";

import type { ModuleViewProps } from "@framework/Module";
import { useViewStatusWriter } from "@framework/StatusWriter";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";

import type { Interfaces } from "../interfaces";

import { showTableAtom } from "./atoms/baseAtoms";
import { waterfallStatisticalDataQueriesAtom } from "./atoms/queryAtoms";
import { WaterfallTable } from "./components/WaterfallTable";
import { useBuildWaterfallPlot } from "./hooks/useBuildWaterfallPlot";

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const statusWriter = useViewStatusWriter(props.viewContext);
    const showTable = useAtomValue(showTableAtom);
    const statisticalDataQueries = useAtomValue(waterfallStatisticalDataQueriesAtom);

    const plotDivRef = React.useRef<HTMLDivElement>(null);
    const plotDivBoundingRect = useElementBoundingRect(plotDivRef);

    const waterfall = useBuildWaterfallPlot(ensembleSet, plotDivBoundingRect.width, plotDivBoundingRect.height);

    statusWriter.setLoading(waterfall.isFetching);
    for (const warning of waterfall.nonBlockingWarnings) {
        statusWriter.addWarning(warning);
    }

    propagateWarningsToStatusWriter(statisticalDataQueries.warnings, statusWriter);

    const infoMessage = waterfall.message?.reason === "incomplete-selection" ? waterfall.message.text : null;
    const errorMessage = waterfall.message?.reason === "failure" ? waterfall.message.text : undefined;

    const hideTable = Boolean(infoMessage || errorMessage) || waterfall.isFetching;

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div ref={plotDivRef} className="min-h-0 flex-1 overflow-hidden">
                <ContentMessageWrapper
                    blocking={waterfall.isFetching}
                    infoMessage={infoMessage ?? undefined}
                    errorMessage={errorMessage}
                >
                    {waterfall.plots}
                </ContentMessageWrapper>
            </div>
            {!hideTable && showTable && waterfall.endpointLabels && waterfall.groups.length > 0 && (
                <div className="px-sm py-xs max-h-1/3 min-h-0 flex-none overflow-auto">
                    <WaterfallTable
                        groups={waterfall.groups}
                        referenceLabel={waterfall.endpointLabels.referenceLabel}
                        comparisonLabel={waterfall.endpointLabels.comparisonLabel}
                    />
                </div>
            )}
        </div>
    );
}
