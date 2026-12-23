import React from "react";

import { useAtomValue, useSetAtom } from "jotai";
import type { PlotDatum, PlotHoverEvent, PlotMouseEvent } from "plotly.js";

import type { DeltaEnsemble } from "@framework/DeltaEnsemble";
import { HoverTopic, useHoverValue, usePublishHoverValue } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import type { RegularEnsemble } from "@framework/RegularEnsemble";
import { useColorSet, useContinuousColorScale } from "@framework/WorkbenchSettings";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ColorScaleGradientType } from "@lib/utils/ColorScale";
import { ContentError, ContentWarning } from "@modules/_shared/components/ContentMessage";
import { Plot } from "@modules/_shared/components/Plot";
import { getNumericPlotlyPointX } from "@modules/_shared/utils/plotlyPoint";

import type { Interfaces } from "../interfaces";
import type { VectorHexColorMap } from "../typesAndEnums";
import { GroupBy } from "../typesAndEnums";

import { isTimestampDashboardControlledAtom } from "./atoms/dashboardSettingAtoms";
import {
    plotTimestampRangeUtcMsAtom,
    queryIsFetchingAtom,
    realizationsQueryHasErrorAtom,
    selectedEnsemblesAtom,
    statisticsQueryHasErrorAtom,
} from "./atoms/derivedAtoms";
import { activeTimestampUtcMsAtom } from "./atoms/persistableFixableAtoms";
import { useDownloadData } from "./hooks/useDownloadData";
import { useMakeResampleFrequencyWarningMessage } from "./hooks/useMakeResampleFrequencyWarningMessage";
import { useMakeViewStatusWriterMessages } from "./hooks/useMakeViewStatusWriterMessages";
import { usePlotBuilder } from "./hooks/usePlotBuilder";
import { usePublishToDataChannels } from "./hooks/usePublishToDataChannels";
import { EnsemblesParameterColoring } from "./utils/ensemblesContinuousParameterColoring";
import { SubplotOwner } from "./utils/PlotBuilder";

export const View = ({ viewContext, workbenchSettings, hoverService }: ModuleViewProps<Interfaces>) => {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const colorByParameter = viewContext.useSettingsToViewInterfaceValue("colorByParameter");
    const parameterIdent = viewContext.useSettingsToViewInterfaceValue("parameterIdent");
    const selectedEnsembles = useAtomValue(selectedEnsemblesAtom);
    const vectorSpecifications = viewContext.useSettingsToViewInterfaceValue("vectorSpecifications");
    const groupBy = viewContext.useSettingsToViewInterfaceValue("groupBy");
    const hasRealizationsQueryError = useAtomValue(realizationsQueryHasErrorAtom);
    const hasStatisticsQueryError = useAtomValue(statisticsQueryHasErrorAtom);
    const isAnyQueryLoading = useAtomValue(queryIsFetchingAtom);
    const plotTimestampRange = useAtomValue(plotTimestampRangeUtcMsAtom);

    const showTimestampMarker = viewContext.useSettingsToViewInterfaceValue("showTimestampMarker");
    const setActiveTimestampUtcMs = useSetAtom(activeTimestampUtcMsAtom);
    const isTimestampDashboardControlled = useAtomValue(isTimestampDashboardControlledAtom);

    const moduleInstanceId = viewContext.getInstanceIdString();

    // A hovered timestamp outside the plot data is left out, as for the marker
    const subscribedHoveredTimestampUtcMs = useHoverValue(HoverTopic.TIMESTAMP, hoverService, moduleInstanceId);
    const hoveredTimestampUtcMs =
        subscribedHoveredTimestampUtcMs !== null &&
        plotTimestampRange &&
        (subscribedHoveredTimestampUtcMs < plotTimestampRange.min ||
            subscribedHoveredTimestampUtcMs > plotTimestampRange.max)
            ? null
            : subscribedHoveredTimestampUtcMs;
    const isHoverExternal = hoverService.getLastHoveredModule() !== moduleInstanceId;
    const setHoveredTimestamp = usePublishHoverValue(HoverTopic.TIMESTAMP, hoverService, moduleInstanceId);

    // Color palettes
    const colorSet = useColorSet(workbenchSettings);
    const parameterColorScale = useContinuousColorScale(workbenchSettings, {
        gradientType: ColorScaleGradientType.Diverging,
    });
    const vectorHexColorMap: VectorHexColorMap = {};
    vectorSpecifications.forEach((vectorSpec, index) => {
        if (vectorSpec.vectorName in vectorHexColorMap) {
            return;
        }
        // If the vector name is not already in map, assign a color
        const color = index === 0 ? colorSet.getFirstColor() : colorSet.getNextColor();
        vectorHexColorMap[vectorSpec.vectorName] = color;
    });
    const subplotOwner = groupBy === GroupBy.TIME_SERIES ? SubplotOwner.VECTOR : SubplotOwner.ENSEMBLE;

    // Create parameter color scale helper
    const ensemblesParameterColoring =
        colorByParameter && parameterIdent
            ? new EnsemblesParameterColoring(selectedEnsembles, parameterIdent, parameterColorScale)
            : null;

    const ensemblesWithoutParameter: (RegularEnsemble | DeltaEnsemble)[] = [];
    let parameterDisplayName: string | null = null;
    if (ensemblesParameterColoring) {
        ensemblesWithoutParameter.push(
            ...selectedEnsembles.filter(
                (ensemble) => !ensemblesParameterColoring.hasParameterForEnsemble(ensemble.getIdent()),
            ),
        );
        parameterDisplayName = ensemblesParameterColoring.getParameterDisplayName();
    }

    useMakeViewStatusWriterMessages(viewContext, parameterDisplayName, ensemblesWithoutParameter);
    usePublishToDataChannels(viewContext, subplotOwner, vectorHexColorMap);

    const resampleFrequencyWarningMessage = useMakeResampleFrequencyWarningMessage();

    // A selection in the plot has no effect while the dashboard controls the time
    const canSelectTimestampInPlot = showTimestampMarker && !isTimestampDashboardControlled;

    const handleClickInChart = React.useCallback(
        function handleClickInChart(e: PlotMouseEvent) {
            if (!canSelectTimestampInPlot) {
                return;
            }
            const clickedPoint: PlotDatum = e.points[0];
            if (!clickedPoint) {
                return;
            }

            const timestampUtcMs = getNumericPlotlyPointX(clickedPoint);
            if (timestampUtcMs !== undefined) {
                setActiveTimestampUtcMs(timestampUtcMs);
            }
        },
        [setActiveTimestampUtcMs, canSelectTimestampInPlot],
    );

    const handleHoverInChart = React.useCallback(
        function handleHoverInChart(e: PlotHoverEvent) {
            const hoveredPoint: PlotDatum | undefined = e.points[0];
            if (!hoveredPoint) {
                return;
            }
            const timestampUtcMs = getNumericPlotlyPointX(hoveredPoint);
            if (timestampUtcMs !== undefined) {
                setHoveredTimestamp(timestampUtcMs);
            }
        },
        [setHoveredTimestamp],
    );

    const handleUnhoverInChart = React.useCallback(
        function handleUnhoverInChart() {
            setHoveredTimestamp(null);
        },
        [setHoveredTimestamp],
    );

    const { assembleCsvAndDownload } = useDownloadData(viewContext);
    const plotBuilder = usePlotBuilder(
        viewContext,
        wrapperDivSize,
        vectorHexColorMap,
        subplotOwner,
        ensemblesParameterColoring,
        hoveredTimestampUtcMs,
        isHoverExternal,
    );

    const hasQueryErrors = hasRealizationsQueryError || hasStatisticsQueryError;

    const viewContent = React.useMemo(
        function createViewContent(): React.ReactNode {
            if (resampleFrequencyWarningMessage !== null) {
                return <ContentWarning>{resampleFrequencyWarningMessage}</ContentWarning>;
            }
            if (hasQueryErrors) {
                return (
                    <ContentError>
                        One or more queries have an error state. See the status messages for details.
                    </ContentError>
                );
            }
            if (!plotBuilder) {
                return (
                    <ContentError>
                        An unhandled error occurred. Plot could not be constructed with the current settings.
                    </ContentError>
                );
            }

            return (
                <Plot
                    plotUpdateReady={!isAnyQueryLoading}
                    onClick={handleClickInChart}
                    onHover={handleHoverInChart}
                    onUnhover={handleUnhoverInChart}
                    onDownloadClick={assembleCsvAndDownload}
                    data={plotBuilder.makePlotData()}
                    layout={plotBuilder.makePlotLayout()}
                />
            );
        },
        [
            plotBuilder,
            hasQueryErrors,
            isAnyQueryLoading,
            resampleFrequencyWarningMessage,
            assembleCsvAndDownload,
            handleClickInChart,
            handleHoverInChart,
            handleUnhoverInChart,
        ],
    );

    // "overflow-hidden" in order to avoid flickering when zooming in browser (chrome)
    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            {viewContent}
        </div>
    );
};
