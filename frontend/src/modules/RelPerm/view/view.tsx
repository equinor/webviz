import React from "react";

import { useAtomValue } from "jotai";

import type { ModuleViewProps } from "@framework/Module";
import { useViewStatusWriter } from "@framework/StatusWriter";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useColorSet } from "@framework/WorkbenchSettings";
import { CircularProgress } from "@lib/components/CircularProgress";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessage, ContentMessageType } from "@modules/_shared/components/ContentMessage/contentMessage";
import { Plot } from "@modules/_shared/components/Plot";
import { propagateAllApiErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";

import type { Interfaces } from "../interfaces";

import { curveNamesAtom, satnumsAtom, saturationAxisNameAtom, tableNameAtom } from "./atoms/baseAtoms";
import { relPermRealizationDataQueriesAtom } from "./atoms/queryAtoms";
import { makeRelPermPlotTitle } from "./utils/createTitle";
import { RelPermPlotBuilder } from "./utils/RelPermPlotBuilder";

export function View({ viewContext, workbenchSession, workbenchSettings }: ModuleViewProps<Interfaces>) {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementBoundingRect(wrapperDivRef);
    const statusWriter = useViewStatusWriter(viewContext);
    const ensembleSet = useEnsembleSet(workbenchSession);
    const colorSet = useColorSet(workbenchSettings);

    const { value: tableName } = useAtomValue(tableNameAtom);
    const { value: saturationAxisName } = useAtomValue(saturationAxisNameAtom);
    const { value: curveNames } = useAtomValue(curveNamesAtom);
    const { value: satnums } = useAtomValue(satnumsAtom);
    const curveType = viewContext.useSettingsToViewInterfaceValue("curveType");
    const visualizationSettings = viewContext.useSettingsToViewInterfaceValue("visualizationSettings");
    const highlightedRealization = viewContext.useSettingsToViewInterfaceValue("highlightedRealization");
    const relPermDataAccessorStatus = useAtomValue(relPermRealizationDataQueriesAtom);
    const propagatedErrorMessages = propagateAllApiErrorsToStatusWriter(relPermDataAccessorStatus.errors, statusWriter);
    const propagatedErrorMessage = propagatedErrorMessages[0] ?? null;
    propagateWarningsToStatusWriter(relPermDataAccessorStatus.warnings, statusWriter);

    const instanceTitle = makeRelPermPlotTitle(curveType, curveNames, visualizationSettings.groupBy);

    statusWriter.setLoading(relPermDataAccessorStatus.isFetching);

    React.useEffect(
        function updateInstanceTitle() {
            viewContext.setInstanceTitle(instanceTitle);
        },
        [instanceTitle, viewContext],
    );

    function makeContent() {
        if (!tableName) {
            return <ContentMessage type={ContentMessageType.INFO}>No relperm table selected.</ContentMessage>;
        }

        if (!saturationAxisName || curveNames.length === 0 || satnums.length === 0) {
            return <ContentMessage type={ContentMessageType.INFO}>No relperm curve selection.</ContentMessage>;
        }

        if (relPermDataAccessorStatus.isFetching) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>
                    <CircularProgress />
                </ContentMessage>
            );
        }

        const hasPartialData = (relPermDataAccessorStatus.dataAccessor?.getEntries().length ?? 0) > 0;
        if (relPermDataAccessorStatus.isError && !hasPartialData) {
            return (
                <ContentMessage type={ContentMessageType.ERROR}>
                    {propagatedErrorMessage ?? "Could not load relperm data."}
                </ContentMessage>
            );
        }

        if (
            !relPermDataAccessorStatus.dataAccessor ||
            relPermDataAccessorStatus.dataAccessor.getEntries().length === 0
        ) {
            return <ContentMessage type={ContentMessageType.INFO}>No relperm data loaded.</ContentMessage>;
        }

        const selectedEnsembles = relPermDataAccessorStatus.dataAccessor.getEntries().flatMap((entry) => {
            const ensemble = ensembleSet.findEnsemble(entry.ensembleIdent);
            return ensemble ? [ensemble] : [];
        });
        const plotBuilder = new RelPermPlotBuilder(relPermDataAccessorStatus.dataAccessor, selectedEnsembles, colorSet);
        const shownLegendColorByValues = new Set<string>();
        const plotData = [
            ...plotBuilder.makeLegendTraces(visualizationSettings.colorBy, shownLegendColorByValues),
            ...(visualizationSettings.showStatisticalFan
                ? plotBuilder.makeStatisticFanTraces(
                      visualizationSettings.colorBy,
                      visualizationSettings.groupBy,
                      shownLegendColorByValues,
                  )
                : []),
            ...(visualizationSettings.showStatisticalLines
                ? plotBuilder.makeStatisticLineTraces(
                      visualizationSettings.colorBy,
                      visualizationSettings.groupBy,
                      visualizationSettings.selectedStatistics,
                      shownLegendColorByValues,
                  )
                : []),
            // A highlighted realization is shown even when the individual realizations are hidden
            ...(visualizationSettings.showIndividualRealizations || highlightedRealization !== null
                ? plotBuilder.makeIndividualRealizationTraces(
                      visualizationSettings.colorBy,
                      visualizationSettings.groupBy,
                      shownLegendColorByValues,
                      highlightedRealization,
                      !visualizationSettings.showIndividualRealizations,
                      // Only while highlighting - otherwise the individual realizations keep their regular color
                      highlightedRealization !== null &&
                          (visualizationSettings.showStatisticalLines || visualizationSettings.showStatisticalFan),
                  )
                : []),
        ];

        if (plotData.length === 0) {
            return <ContentMessage type={ContentMessageType.INFO}>No relperm plot layers selected.</ContentMessage>;
        }

        return (
            <Plot
                data={plotData}
                layout={plotBuilder.makeLayout(
                    wrapperDivSize,
                    curveType,
                    saturationAxisName,
                    visualizationSettings.groupBy,
                    visualizationSettings.yAxisScale,
                )}
                config={{ scrollZoom: true }}
            />
        );
    }

    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <div style={{ height: wrapperDivSize.height }}>{makeContent()}</div>
        </div>
    );
}
