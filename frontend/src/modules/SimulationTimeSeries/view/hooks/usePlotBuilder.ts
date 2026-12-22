import React from "react";

import { useAtomValue } from "jotai";

import type { ViewContext } from "@framework/ModuleContext";
import type { Size2D } from "@lib/utils/geometry";
import type { Interfaces } from "@modules/SimulationTimeSeries/interfaces";
import { isInvalidStatisticsResampleFrequency } from "@modules/SimulationTimeSeries/utils/resamplingFrequencyUtils";

import type { VectorHexColorMap } from "../../typesAndEnums";
import { VisualizationMode } from "../../typesAndEnums";
import { resampleFrequencyAtom } from "../atoms/baseAtoms";
import { effectiveTimestampUtcMsAtom, highlightedRealizationAtom } from "../atoms/dashboardSettingAtoms";
import {
    loadedRegularEnsembleVectorSpecificationsAndHistoricalDataAtom,
    loadedVectorSpecificationsAndObservationDataAtom,
    loadedVectorSpecificationsAndRealizationDataAtom,
    loadedVectorSpecificationsAndStatisticsDataAtom,
} from "../atoms/derivedAtoms";
import type { EnsemblesParameterColoring } from "../utils/ensemblesContinuousParameterColoring";
import { PlotBuilder } from "../utils/PlotBuilder";
import type { SubplotOwner } from "../utils/PlotBuilder";
import {
    filterVectorSpecificationAndFanchartStatisticsDataArray,
    filterVectorSpecificationAndIndividualStatisticsDataArray,
} from "../utils/vectorSpecificationsAndQueriesUtils";

import { useMakeEnsembleDisplayNameFunc } from "./useMakeEnsembleDisplayNameFunc";

export function usePlotBuilder(
    viewContext: ViewContext<Interfaces>,
    wrapperDivSize: Size2D,
    vectorHexColorMap: VectorHexColorMap,
    subplotOwner: SubplotOwner,
    ensemblesParameterColoring: EnsemblesParameterColoring | null,
    hoveredTimestampUtcMs: number | null = null,
    isHoverExternal = false,
): PlotBuilder | null {
    const visualizationMode = viewContext.useSettingsToViewInterfaceValue("visualizationMode");
    const showObservations = viewContext.useSettingsToViewInterfaceValue("showObservations");
    const vectorSpecifications = viewContext.useSettingsToViewInterfaceValue("vectorSpecifications");
    const showHistorical = viewContext.useSettingsToViewInterfaceValue("showHistorical");
    const statisticsSelection = viewContext.useSettingsToViewInterfaceValue("statisticsSelection");
    const subplotLimitation = viewContext.useSettingsToViewInterfaceValue("subplotLimitation");

    const resampleFrequency = useAtomValue(resampleFrequencyAtom);
    const loadedVectorSpecificationsAndRealizationData = useAtomValue(loadedVectorSpecificationsAndRealizationDataAtom);
    const loadedVectorSpecificationsAndStatisticsData = useAtomValue(loadedVectorSpecificationsAndStatisticsDataAtom);
    const loadedVectorSpecificationsAndObservationData = useAtomValue(loadedVectorSpecificationsAndObservationDataAtom);
    const loadedVectorSpecificationsAndHistoricalData = useAtomValue(
        loadedRegularEnsembleVectorSpecificationsAndHistoricalDataAtom,
    );
    const makeEnsembleDisplayName = useMakeEnsembleDisplayNameFunc();

    const colorByParameter = viewContext.useSettingsToViewInterfaceValue("colorByParameter");
    const showTimestampMarker = viewContext.useSettingsToViewInterfaceValue("showTimestampMarker");
    const effectiveTimestamp = useAtomValue(effectiveTimestampUtcMsAtom);
    const highlightedRealization = useAtomValue(highlightedRealizationAtom);

    // The marker is left out when the timestamp is outside the plot data
    const markerTimestampUtcMs =
        showTimestampMarker && effectiveTimestamp.isValidInContext ? effectiveTimestamp.value : null;

    // No highlight is active when none of the shown realization data has the realization, i.e. nothing is dimmed
    const isHighlightedRealizationInData = React.useMemo(
        function checkHighlightedRealizationInData() {
            return loadedVectorSpecificationsAndRealizationData.some((elm) =>
                elm.data.some((realizationData) => realizationData.realization === highlightedRealization),
            );
        },
        [loadedVectorSpecificationsAndRealizationData, highlightedRealization],
    );

    // Do not assemble plot for invalid statistical resampling frequency
    if (isInvalidStatisticsResampleFrequency(resampleFrequency, visualizationMode)) {
        return null;
    }

    const scatterType =
        visualizationMode === VisualizationMode.INDIVIDUAL_REALIZATIONS ||
        visualizationMode === VisualizationMode.STATISTICS_AND_REALIZATIONS
            ? "scattergl"
            : "scatter";

    const plotBuilder = new PlotBuilder(
        subplotOwner,
        vectorSpecifications ?? [],
        resampleFrequency,
        makeEnsembleDisplayName,
        vectorHexColorMap,
        wrapperDivSize.width,
        wrapperDivSize.height,
        ensemblesParameterColoring ?? undefined,
        subplotLimitation.direction,
        subplotLimitation.maxDirectionElements,
        scatterType,
    );

    plotBuilder.setHighlightedRealizationNumber(isHighlightedRealizationInData ? highlightedRealization : null);

    // Add traces based on visualization mode
    if (
        colorByParameter &&
        ensemblesParameterColoring &&
        visualizationMode === VisualizationMode.INDIVIDUAL_REALIZATIONS
    ) {
        plotBuilder.addRealizationTracesColoredByParameter(loadedVectorSpecificationsAndRealizationData);
    }
    if (!colorByParameter && visualizationMode === VisualizationMode.INDIVIDUAL_REALIZATIONS) {
        const useIncreasedBrightness = false;
        plotBuilder.addRealizationsTraces(loadedVectorSpecificationsAndRealizationData, useIncreasedBrightness);
    }
    if (visualizationMode === VisualizationMode.STATISTICAL_FANCHART) {
        const selectedVectorsFanchartStatisticData = filterVectorSpecificationAndFanchartStatisticsDataArray(
            loadedVectorSpecificationsAndStatisticsData,
            statisticsSelection.FanchartStatisticsSelection,
        );
        plotBuilder.addFanchartTraces(selectedVectorsFanchartStatisticData);
    }
    if (visualizationMode === VisualizationMode.STATISTICAL_LINES) {
        const highlightStatistics = false;
        const selectedVectorsIndividualStatisticData = filterVectorSpecificationAndIndividualStatisticsDataArray(
            loadedVectorSpecificationsAndStatisticsData,
            statisticsSelection.IndividualStatisticsSelection,
        );
        plotBuilder.addStatisticsTraces(selectedVectorsIndividualStatisticData, highlightStatistics);
    }
    if (visualizationMode === VisualizationMode.STATISTICS_AND_REALIZATIONS) {
        const useIncreasedBrightness = true;
        const highlightStatistics = true;
        const selectedVectorsIndividualStatisticData = filterVectorSpecificationAndIndividualStatisticsDataArray(
            loadedVectorSpecificationsAndStatisticsData,
            statisticsSelection.IndividualStatisticsSelection,
        );
        plotBuilder.addRealizationsTraces(loadedVectorSpecificationsAndRealizationData, useIncreasedBrightness);
        plotBuilder.addStatisticsTraces(selectedVectorsIndividualStatisticData, highlightStatistics);
    }

    // Observations and historical data
    if (showHistorical) {
        plotBuilder.addHistoryTraces(loadedVectorSpecificationsAndHistoricalData);
    }
    if (showObservations) {
        plotBuilder.addObservationsTraces(loadedVectorSpecificationsAndObservationData);
    }

    // Add time annotation if effective timestamp is set
    if (markerTimestampUtcMs !== null) {
        plotBuilder.addTimeAnnotation(markerTimestampUtcMs);
    }

    plotBuilder.setHoveredTimestamp(hoveredTimestampUtcMs, isHoverExternal);

    plotBuilder.prepareLegendsAndTitles();
    plotBuilder.prepareAnnotations();

    return plotBuilder;
}
