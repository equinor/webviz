import React from "react";

import { useAtomValue } from "jotai";

import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../interfaces";

import { showTableAtom } from "./atoms/baseAtoms";
import { waterfallStatisticalDataQueriesAtom } from "./atoms/queryAtoms";
import { WaterfallPlot } from "./components/WaterfallPlot";
import { WaterfallTable } from "./components/WaterfallTable";
import { useWaterfallComputation } from "./hooks/useWaterfallComputation";

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const statusWriter = useStatusWriter(props.viewContext);
    const showTable = useAtomValue(showTableAtom);
    const statisticalDataQueries = useAtomValue(waterfallStatisticalDataQueriesAtom);

    const waterfall = useWaterfallComputation(ensembleSet);

    statusWriter.setLoading(waterfall.isFetching);
    for (const warning of waterfall.nonBlockingWarnings) {
        statusWriter.addWarning(warning);
    }

    reportQueryErrors(statusWriter, statisticalDataQueries.queryResults);
    propagateWarningsToStatusWriter(statisticalDataQueries.warnings, statusWriter);
    useLogQueries(props.viewContext, statisticalDataQueries.queryResults);

    const infoMessage = waterfall.message?.reason === "incomplete-selection" ? waterfall.message.text : null;
    const errorMessage = waterfall.message?.reason === "failure" ? waterfall.message.text : undefined;

    return (
        <ContentMessageWrapper
            className="flex flex-col"
            blocking={waterfall.isFetching}
            infoMessage={infoMessage ?? undefined}
            errorMessage={errorMessage}
        >
            <WaterfallPlot {...waterfall.plotData} />
            {showTable && (
                <div className="px-sm py-xs max-h-1/3 min-h-0 flex-none overflow-auto">
                    <WaterfallTable
                        groups={waterfall.plotData.groups}
                        referenceLabel={waterfall.plotData.referenceLabel}
                        comparisonLabel={waterfall.plotData.comparisonLabel}
                    />
                </div>
            )}
        </ContentMessageWrapper>
    );
}
