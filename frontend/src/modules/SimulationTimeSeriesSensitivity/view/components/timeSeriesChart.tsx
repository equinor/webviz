import type React from "react";

import type { Layout, PlotDatum, PlotHoverEvent, PlotMouseEvent } from "plotly.js";

import type { HoverService } from "@framework/HoverService";
import { TimeSeriesPlotWithMarker } from "@modules/_shared/components/TimeSeriesPlotWithMarker";
import { getHoverTimestampUtcMs, getNumericPlotlyPointX } from "@modules/_shared/utils/plotlyPoint";

import type { TimeSeriesPlotlyTrace } from "../utils/createTracesUtils";

export type TimeSeriesChartHoverInfo = {
    timestampUtcMs: number;
    realization?: number;
    shiftKeyIsDown?: boolean;
};

export type TimeSeriesChartProps = {
    traceDataArr: TimeSeriesPlotlyTrace[];
    title: string;
    activeTimestampUtcMs?: number;
    hoverService: HoverService;
    moduleInstanceId: string;
    uirevision?: string;
    onHover?: (hoverData: TimeSeriesChartHoverInfo | null) => void;
    onClick?: (timestampUtcMs: number) => void;
    height?: number | 100;
    width?: number | 100;
};

export const TimeSeriesChart: React.FC<TimeSeriesChartProps> = (props) => {
    function handleClick(e: PlotMouseEvent) {
        const clickedPoint: PlotDatum = e.points[0];
        if (!clickedPoint || !props.onClick) {
            return;
        }

        const timestampUtcMs = getNumericPlotlyPointX(clickedPoint);
        if (timestampUtcMs !== undefined) {
            props.onClick(timestampUtcMs);
        }
    }

    function handleHover(e: PlotHoverEvent) {
        if (!props.onHover) {
            return;
        }

        const timestampUtcMs = getHoverTimestampUtcMs(e);
        if (timestampUtcMs === undefined) {
            return;
        }

        // Without a hovered point (cursor over empty chart area) there is no realization, and the
        // cursor time is arbitrary, so it must not be used for shift-selecting the timestamp marker
        const hoveredPoint: PlotDatum | undefined = e.points[0];
        let maybeRealizationNumber: number | undefined;
        if (hoveredPoint) {
            const traceData = hoveredPoint.data as TimeSeriesPlotlyTrace;
            if (typeof traceData.realizationNumber === "number") {
                maybeRealizationNumber = traceData.realizationNumber;
            }
        }

        const hoverInfo: TimeSeriesChartHoverInfo = {
            timestampUtcMs: timestampUtcMs,
            realization: maybeRealizationNumber,
            shiftKeyIsDown: hoveredPoint ? e.event.shiftKey : false,
        };
        props.onHover(hoverInfo);
    }

    function handleUnHover() {
        if (props.onHover) {
            props.onHover(null);
        }
    }

    const layout: Partial<Layout> = {
        width: props.width,
        height: props.height,
        xaxis: { type: "date" },
        title: { text: props.title },
        legend: {
            orientation: "h",
            valign: "bottom",
            // At 0, the legend overlaps with the axis text. This value should
            // generally avoid the text, but might be off for some screen sizes
            y: -0.06,
            x: 1,
            xanchor: "right",
            yanchor: "top",
        },
        margin: {
            t: 50,
            b: 40,
            l: 60,
            r: 30,
        },

        uirevision: props.uirevision,
        hoveranywhere: true,
    };

    return (
        <TimeSeriesPlotWithMarker
            data={props.traceDataArr}
            layout={layout}
            activeTimestampUtcMs={props.activeTimestampUtcMs}
            hoverService={props.hoverService}
            moduleInstanceId={props.moduleInstanceId}
            onClick={handleClick}
            onHover={handleHover}
            onUnhover={handleUnHover}
        />
    );
};
