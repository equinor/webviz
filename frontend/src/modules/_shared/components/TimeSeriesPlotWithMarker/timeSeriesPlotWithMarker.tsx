import React from "react";

import type { PlotlyHTMLElement } from "plotly.js";
import type { Figure } from "react-plotly.js";

import type { HoverService } from "@framework/HoverService";
import type { PlotProps } from "@modules/_shared/components/Plot";
import { Plot } from "@modules/_shared/components/Plot";

import type { TimeMarkersOverlayHandle } from "./_components/timeMarkersOverlay";
import { TimeMarkersOverlay } from "./_components/timeMarkersOverlay";

export type TimeSeriesPlotWithMarkerProps = PlotProps & {
    activeTimestampUtcMs?: number | null;
    hoverService: HoverService;
    moduleInstanceId: string;
};

/**
 * Plot with time markers (active and hovered timestamp) drawn as an HTML overlay.
 *
 * Plotly lifecycle events are forwarded to the overlay through its imperative handle, so plot
 * events only re-render the overlay, never this component or the plot.
 */
export function TimeSeriesPlotWithMarker(props: TimeSeriesPlotWithMarkerProps): React.ReactNode {
    const {
        activeTimestampUtcMs,
        hoverService,
        moduleInstanceId,
        onInitialized,
        onPurge,
        onAfterPlot,
        onRelayouting,
        ...plotProps
    } = props;

    const overlayRef = React.useRef<TimeMarkersOverlayHandle>(null);

    // Caller handlers are read through a ref, so the handlers given to the plot stay stable and
    // react-plotly never has to re-attach them
    const callerHandlersRef = React.useRef({ onInitialized, onPurge, onAfterPlot, onRelayouting });
    callerHandlersRef.current = { onInitialized, onPurge, onAfterPlot, onRelayouting };

    const handleInitialized = React.useCallback(function handleInitialized(figure: Figure, graphDiv: HTMLElement) {
        overlayRef.current?.setGraphDiv(graphDiv as PlotlyHTMLElement);
        callerHandlersRef.current.onInitialized?.(figure, graphDiv);
    }, []);

    // Called by react-plotly before Plotly.purge strips the graph div
    const handlePurge = React.useCallback(function handlePurge(figure: Figure, graphDiv: HTMLElement) {
        overlayRef.current?.setGraphDiv(null);
        callerHandlersRef.current.onPurge?.(figure, graphDiv);
    }, []);

    const handleAfterPlot = React.useCallback(function handleAfterPlot(event: unknown) {
        overlayRef.current?.notifyGeometryChanged();
        callerHandlersRef.current.onAfterPlot?.(event);
    }, []);

    const handleRelayouting = React.useCallback(function handleRelayouting(event: unknown) {
        overlayRef.current?.notifyGeometryChanged();
        callerHandlersRef.current.onRelayouting?.(event);
    }, []);

    return (
        <div className="relative h-full w-full">
            <Plot
                {...plotProps}
                onInitialized={handleInitialized}
                onPurge={handlePurge}
                onAfterPlot={handleAfterPlot}
                onRelayouting={handleRelayouting}
            />
            <TimeMarkersOverlay
                ref={overlayRef}
                activeTimestampUtcMs={activeTimestampUtcMs}
                hoverService={hoverService}
                moduleInstanceId={moduleInstanceId}
            />
        </div>
    );
}
