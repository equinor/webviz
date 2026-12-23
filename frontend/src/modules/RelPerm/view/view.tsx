import React from "react";

import { useAtomValue } from "jotai";

import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useColorSet } from "@framework/WorkbenchSettings";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../interfaces";

import {
    curveNamesAtom,
    ensembleIdentsWithTableDefinitionAtom,
    satnumsAtom,
    saturationAxisNameAtom,
    tableNameAtom,
} from "./atoms/baseAtoms";
import { highlightedRealizationAtom } from "./atoms/dashboardSettingAtoms";
import { relPermRealizationDataQueriesAtom } from "./atoms/queryAtoms";
import { makeRelPermPlotTitle } from "./utils/createTitle";
import { RelPermPlotBuilder } from "./utils/RelPermPlotBuilder";

const PLOT_CONFIG = { scrollZoom: true };

export function View({ viewContext, workbenchSession, workbenchSettings }: ModuleViewProps<Interfaces>) {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementBoundingRect(wrapperDivRef);
    const statusWriter = useStatusWriter(viewContext);
    const ensembleSet = useEnsembleSet(workbenchSession);
    const colorSet = useColorSet(workbenchSettings);

    const { isValidInContext: ensembleIdentsValid } = useAtomValue(ensembleIdentsWithTableDefinitionAtom);
    const { isValidInContext: tableNameValid } = useAtomValue(tableNameAtom);
    const { value: saturationAxisName, isValidInContext: saturationAxisNameValid } =
        useAtomValue(saturationAxisNameAtom);
    const { value: curveNames, isValidInContext: curveNamesValid } = useAtomValue(curveNamesAtom);
    const { isValidInContext: satnumsValid } = useAtomValue(satnumsAtom);
    const curveType = viewContext.useSettingsToViewInterfaceValue("curveType");
    const visualizationSettings = viewContext.useSettingsToViewInterfaceValue("visualizationSettings");
    const highlightedRealization = useAtomValue(highlightedRealizationAtom);
    const relPermDataAccessorStatus = useAtomValue(relPermRealizationDataQueriesAtom);

    reportQueryErrors(statusWriter, relPermDataAccessorStatus.queryResults);
    useLogQueries(viewContext, relPermDataAccessorStatus.queryResults);
    propagateWarningsToStatusWriter(relPermDataAccessorStatus.warnings, statusWriter);

    const instanceTitle = makeRelPermPlotTitle(curveType, curveNames, visualizationSettings.groupBy);

    statusWriter.setLoading(relPermDataAccessorStatus.isFetching);

    React.useEffect(
        function updateInstanceTitle() {
            viewContext.setInstanceTitle(instanceTitle);
        },
        [instanceTitle, viewContext],
    );

    const hasData = (relPermDataAccessorStatus.dataAccessor?.getEntries().length ?? 0) > 0;
    const isSelectionInvalid =
        ensembleSet.hasAnyRegularEnsembles() &&
        (!ensembleIdentsValid || !tableNameValid || !saturationAxisNameValid || !curveNamesValid || !satnumsValid);

    const dataAccessor = relPermDataAccessorStatus.dataAccessor;

    const plotBuilder = React.useMemo(
        function makePlotBuilder() {
            if (isSelectionInvalid || !dataAccessor || !hasData) {
                return null;
            }

            const selectedEnsembles = dataAccessor.getEntries().flatMap((entry) => {
                const ensemble = ensembleSet.findEnsemble(entry.ensembleIdent);
                return ensemble ? [ensemble] : [];
            });
            return new RelPermPlotBuilder(dataAccessor, selectedEnsembles, colorSet);
        },
        [isSelectionInvalid, dataAccessor, hasData, ensembleSet, colorSet],
    );

    // The traces do not depend on the size of the view, so resizing only recomputes the layout
    const plotData = React.useMemo(
        function makePlotData() {
            if (!plotBuilder) {
                return null;
            }

            const shownLegendColorByValues = new Set<string>();
            return [
                ...plotBuilder.makeLegendTraces(visualizationSettings.colorBy, shownLegendColorByValues),
                ...(visualizationSettings.showStatisticalFan
                    ? plotBuilder.makeStatisticFanTraces(
                          visualizationSettings.colorBy,
                          visualizationSettings.groupBy,
                          shownLegendColorByValues,
                      )
                    : []),
                // Highlighting only applies to the individual realizations
                ...(visualizationSettings.showIndividualRealizations
                    ? plotBuilder.makeIndividualRealizationTraces(
                          visualizationSettings.colorBy,
                          visualizationSettings.groupBy,
                          shownLegendColorByValues,
                          highlightedRealization,
                      )
                    : []),
                // Statistic lines are drawn on top of the individual realizations
                ...(visualizationSettings.showStatisticalLines
                    ? plotBuilder.makeStatisticLineTraces(
                          visualizationSettings.colorBy,
                          visualizationSettings.groupBy,
                          visualizationSettings.selectedStatistics,
                          shownLegendColorByValues,
                      )
                    : []),
            ];
        },
        [plotBuilder, visualizationSettings, highlightedRealization],
    );

    const plotLayout = React.useMemo(
        function makePlotLayout() {
            return (
                plotBuilder?.makeLayout(
                    wrapperDivSize,
                    curveType,
                    saturationAxisName,
                    visualizationSettings.groupBy,
                    visualizationSettings.yAxisScale,
                ) ?? null
            );
        },
        [plotBuilder, wrapperDivSize, curveType, saturationAxisName, visualizationSettings],
    );

    // Ordered from lowest to highest priority within each kind, as a later message overrides an earlier one.
    // While fetching, the wrapper's blocking overlay covers the not yet available content instead.
    let infoMessage: string | undefined;
    let errorMessage: string | undefined;

    if (!relPermDataAccessorStatus.isFetching && !hasData) {
        infoMessage = "No relperm data loaded.";
    }
    if (isSelectionInvalid) {
        infoMessage = "Invalid selection - see the settings.";
    }

    if (!relPermDataAccessorStatus.isFetching && relPermDataAccessorStatus.isError && !hasData) {
        errorMessage = "Could not load relperm data.";
    }

    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <div style={{ height: wrapperDivSize.height }}>
                <ContentMessageWrapper
                    blocking={relPermDataAccessorStatus.isFetching}
                    infoMessage={infoMessage}
                    errorMessage={errorMessage}
                >
                    {plotData && plotLayout && <Plot data={plotData} layout={plotLayout} config={PLOT_CONFIG} />}
                </ContentMessageWrapper>
            </div>
        </div>
    );
}
