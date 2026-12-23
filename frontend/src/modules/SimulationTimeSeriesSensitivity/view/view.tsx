import React from "react";

import { useAtomValue, useSetAtom } from "jotai";

import { HoverTopic, useHoverValue, usePublishHoverValue } from "@framework/HoverService";
import type { ModuleViewProps } from "@framework/Module";
import { useColorSet } from "@framework/WorkbenchSettings";
import { useElementSize } from "@lib/hooks/useElementSize";
import { simulationVectorDescription } from "@modules/_shared/reservoirSimulationStringUtils";

import type { Interfaces } from "../interfaces";

import { vectorSpecificationAtom } from "./atoms/baseAtoms";
import { effectiveTimestampUtcMsAtom, isTimestampDashboardControlledAtom } from "./atoms/dashboardSettingAtoms";
import { plotTimestampRangeUtcMsAtom } from "./atoms/derivedAtoms";
import { activeTimestampUtcMsAtom } from "./atoms/persistableFixableAtoms";
import type { TimeSeriesChartHoverInfo } from "./components/timeSeriesChart";
import { TimeSeriesChart } from "./components/timeSeriesChart";
import { useMakeViewStatusWriterMessages } from "./hooks/useMakeViewStatusWriterMessages";
import { usePublishToDataChannels } from "./hooks/usePublishToDataChannels";
import { useTimeSeriesChartTracesDataArrayBuilder } from "./hooks/useTimeSeriesChartTracesDataArrayBuilder";

export const View = ({ viewContext, workbenchSettings, hoverService }: ModuleViewProps<Interfaces>) => {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const showTimestampMarker = viewContext.useSettingsToViewInterfaceValue("showTimestampMarker");
    const setActiveTimestampUtcMs = useSetAtom(activeTimestampUtcMsAtom);
    const effectiveTimestampUtcMs = useAtomValue(effectiveTimestampUtcMsAtom);
    const isTimestampDashboardControlled = useAtomValue(isTimestampDashboardControlledAtom);
    const vectorSpecification = useAtomValue(vectorSpecificationAtom);
    const plotTimestampRange = useAtomValue(plotTimestampRangeUtcMsAtom);

    // The marker is left out when the timestamp is outside the plot data
    const markerTimestampUtcMs =
        showTimestampMarker && effectiveTimestampUtcMs.isValidInContext
            ? (effectiveTimestampUtcMs.value ?? undefined)
            : undefined;

    // A selection in the plot has no effect while the dashboard controls the time
    const canSelectTimestampInPlot = showTimestampMarker && !isTimestampDashboardControlled;

    const descriptiveVectorName = vectorSpecification
        ? simulationVectorDescription(vectorSpecification?.vectorName)
        : "";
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

    const setHoveredTimestamp = usePublishHoverValue(HoverTopic.TIMESTAMP, hoverService, moduleInstanceId);
    const setHoveredRealization = usePublishHoverValue(HoverTopic.REALIZATION, hoverService, moduleInstanceId);

    useMakeViewStatusWriterMessages(viewContext);
    usePublishToDataChannels(viewContext);

    const colorSet = useColorSet(workbenchSettings);
    const traceDataArr = useTimeSeriesChartTracesDataArrayBuilder(colorSet);

    function handleHoverInChart(hoverInfo: TimeSeriesChartHoverInfo | null) {
        if (hoverInfo) {
            if (hoverInfo.shiftKeyIsDown && canSelectTimestampInPlot) {
                setActiveTimestampUtcMs(hoverInfo.timestampUtcMs);
            }

            setHoveredTimestamp(hoverInfo.timestampUtcMs);

            if (typeof hoverInfo.realization === "number") {
                setHoveredRealization(hoverInfo.realization);
            }
        } else {
            setHoveredTimestamp(null);
            setHoveredRealization(null);
        }
    }

    function handleClickInChart(timestampUtcMs: number) {
        if (!canSelectTimestampInPlot) {
            return;
        }
        setActiveTimestampUtcMs(timestampUtcMs);
    }

    // "overflow-hidden" in order to avoid flickering when zooming in browser (chrome)
    return (
        <div className="h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <TimeSeriesChart
                traceDataArr={traceDataArr}
                title={descriptiveVectorName}
                uirevision={vectorSpecification?.vectorName}
                markerTimestampUtcMs={markerTimestampUtcMs}
                hoveredTimestampUtcMs={hoveredTimestampUtcMs ?? undefined}
                isHoverExternal={hoverService.getLastHoveredModule() !== moduleInstanceId}
                onClick={handleClickInChart}
                onHover={handleHoverInChart}
                height={wrapperDivSize.height}
                width={wrapperDivSize.width}
            />
        </div>
    );
};
