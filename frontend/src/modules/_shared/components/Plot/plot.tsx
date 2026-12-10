import React from "react";

import { cloneDeep, isEqual, merge } from "lodash-es";
import type { PlotlyHTMLElement } from "plotly.js";
import type { PlotParams } from "react-plotly.js";
import BasePlot from "react-plotly.js";

import { GpuResourceBoundary } from "@framework/components/GpuResourceBoundary";
import { createManualContextLossAdapter } from "@framework/components/GpuResourceBoundary/adapters/manualContextLossAdapter";

import type { TimeMarkersConfig } from "./timeMarkersOverlay";
import { TimeMarkersOverlay } from "./timeMarkersOverlay";

export type PlotProps = {
    /**
     * Informs if data/layout changes are ready to be applied
     */
    plotUpdateReady?: boolean;
    /**
     * Optional click handler for a download button in the modebar.
     * When provided, a download icon is added to the Plotly modebar.
     */
    onDownloadClick?: () => void;
    /**
     * Hover/active timestamp markers drawn as an overlay on top of the plot. Unlike shapes and annotations in
     * the layout, updating them does not make Plotly recalculate all traces.
     */
    timeMarkers?: TimeMarkersConfig;

    layout?: Partial<Plotly.Layout>;
    data?: Partial<Plotly.Data>[];
    config?: Partial<Plotly.Config>;
} & Omit<PlotParams, "data" | "layout" | "config" | "onWebGlContextLost">;

const DOWNLOAD_ICON: Plotly.Icon = {
    width: 24,
    height: 24,
    path: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
};

const DEFAULT_CONFIG: Partial<Plotly.Config> = {
    modeBarButtonsToRemove: [
        "toImage",
        "sendChartToCloud",
        "autoScale2d",
        "zoomIn2d",
        "zoomOut2d",
        "lasso2d",
        "select2d",
    ],
    displaylogo: false,
    responsive: true,
    displayModeBar: "hover",
    scrollZoom: true,
};

const DEFAULT_LAYOUT: Partial<Plotly.Layout> = {
    // By default, we try to keep the ui changes stable
    uirevision: "revision_stable",
    modebar: { orientation: "v" },
    dragmode: "pan",
    legend: {
        x: 0.98,
        y: 0,
        xanchor: "right",
        yanchor: "top",
        bgcolor: "rgba(255, 255, 255, 0.8)",
        bordercolor: "#ccc",
        borderwidth: 1,
        orientation: "h",
        font: { size: 10 },
    },
};

/**
 * A wrapper utility of react-plotly that avoids the loss of UI state (zoom/pan/select)
 * ! This component is still a bit unstable, and might reset if re-rendered multiple
 * ! times in succession. Try to keep property references as stable as possible
 */
export function Plot(props: PlotProps): React.ReactNode {
    const { plotUpdateReady, onDownloadClick, timeMarkers, layout, data, config, ...otherProps } = props;

    // Default to true if not defined
    const shouldApplyPlotUpdate = plotUpdateReady ?? true;

    // Store previous prop to avoid unnecessary rerenders
    const [prevLayout, setPrevLayout] = React.useState<PlotProps["layout"]>(layout);
    const [prevData, setPrevData] = React.useState<PlotProps["data"]>(data);
    const [prevConfig, setPrevConfig] = React.useState<PlotProps["config"]>(config);

    // ! Plotly seems to mutate objects given to it as props, so we need to clone them
    // ! For example, it changed the data's xAxis from "x1" to "x"
    const [stableLayout, setStableLayout] = React.useState<PlotProps["layout"]>(layout);
    const [stableData, setStableData] = React.useState<PlotProps["data"]>(data);
    const [stableConfig, setStableConfig] = React.useState<PlotProps["config"]>(config);

    const [stableOtherProps, setStableOtherProps] = React.useState<typeof otherProps>(otherProps);

    // Use ref for download click handler so Plotly's cached modebar always calls the latest callback
    const onDownloadClickRef = React.useRef(onDownloadClick);
    onDownloadClickRef.current = onDownloadClick;

    // The graph div is only needed by the time markers overlay. It is replaced whenever the plot is
    // re-created (e.g. GPU resource recovery), and react-plotly calls onInitialized for each new one.
    const [graphDiv, setGraphDiv] = React.useState<PlotlyHTMLElement | null>(null);
    const userOnInitialized = stableOtherProps.onInitialized;
    const handleInitialized = React.useCallback(
        function handleInitialized(figure: Parameters<NonNullable<typeof userOnInitialized>>[0], div: HTMLElement) {
            setGraphDiv(div as PlotlyHTMLElement);
            userOnInitialized?.(figure, div);
        },
        [userOnInitialized],
    );
    const hasTimeMarkers = timeMarkers != null;

    // Plotly's regl-backed WebGL traces (scattergl, heatmapgl, etc.) do not reliably rebuild their
    // GPU resources after a context loss, and Plotly only exposes a "context lost" signal
    // (onWebGlContextLost) with no restored counterpart - so we feed that single signal into a
    // manual adapter and let GpuResourceBoundary's "remount" strategy (a fresh Plotly.newPlot)
    // clear the lost state.
    const adapter = React.useMemo(() => createManualContextLossAdapter(), []);
    const handleWebGlContextLost = React.useCallback(
        (info?: { event?: Event }) => {
            // The Vite-injected plotly patch (vite-plugin-plotly-webgl-context-release) deliberately
            // loses the WebGL context when plotly tears down its gl canvases, so the browser reclaims
            // it instead of leaking. Plotly forwards that as a context-loss signal too - ignore it on
            // a canvas we stamped; it is not a real browser eviction.
            const target = info?.event?.target as (Element & { __webvizContextReleased?: boolean }) | undefined;
            if (target?.__webvizContextReleased) {
                return;
            }
            adapter.notifyContextLost();
        },
        [adapter],
    );

    if (shouldApplyPlotUpdate && !isEqual(prevLayout, layout)) {
        setPrevLayout(layout);
        setStableLayout(cloneDeep(layout));
    }

    if (shouldApplyPlotUpdate && !isEqual(prevData, data)) {
        setPrevData(data);
        setStableData(cloneDeep(data));
    }

    if (shouldApplyPlotUpdate && !isEqual(prevConfig, config)) {
        setPrevConfig(config);
        setStableConfig(cloneDeep(config));
    }

    if (shouldApplyPlotUpdate && !isEqual(stableOtherProps, otherProps)) {
        setStableOtherProps(otherProps);
    }

    // Keep the `config` object referentially stable across data/layout updates. Plotly.react()
    // falls back to a full Plotly.newPlot() (tearing down and recreating the WebGL contexts) when
    // it detects a config change, and it compares by value - a fresh `modeBarButtonsToAdd` array or
    // `click` closure on every render counts as "changed". The download click handler is read
    // through a ref so this closure never has to be recreated.
    const hasDownloadHandler = onDownloadClick != null;
    const configWithDefaults = React.useMemo(() => {
        const modeBarButtonsToAdd: Plotly.ModeBarButtonAny[] = [...(stableConfig?.modeBarButtonsToAdd ?? [])];
        if (hasDownloadHandler) {
            modeBarButtonsToAdd.push({
                name: "download",
                title: "Download data",
                icon: DOWNLOAD_ICON,
                click: () => onDownloadClickRef.current?.(),
            });
        }
        return { ...merge({}, DEFAULT_CONFIG, stableConfig), modeBarButtonsToAdd };
    }, [stableConfig, hasDownloadHandler]);

    const plotElement = React.useMemo(() => {
        const layoutWithDefaults = merge({}, DEFAULT_LAYOUT, stableLayout);

        return (
            <BasePlot
                {...stableOtherProps}
                data={stableData}
                layout={layoutWithDefaults}
                config={configWithDefaults}
                onInitialized={hasTimeMarkers ? handleInitialized : userOnInitialized}
                onWebGlContextLost={handleWebGlContextLost}
            />
        );
    }, [
        configWithDefaults,
        stableData,
        stableLayout,
        stableOtherProps,
        handleWebGlContextLost,
        hasTimeMarkers,
        handleInitialized,
        userOnInitialized,
    ]);

    const plot = (
        <GpuResourceBoundary adapter={adapter} recoveryStrategy="remount">
            {plotElement}
        </GpuResourceBoundary>
    );

    if (!timeMarkers) {
        return plot;
    }

    return (
        <div className="relative h-full w-full">
            {plot}
            <TimeMarkersOverlay graphDiv={graphDiv} {...timeMarkers} />
        </div>
    );
}
