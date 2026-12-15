import React from "react";

import { HoverService, HoverTopic } from "@framework/HoverService";
import { TimeSeriesPlotWithMarker } from "@modules/_shared/components/TimeSeriesPlotWithMarker";

type Props = {
    activeTimestampUtcMs: number;
};

const START_UTC_MS = Date.UTC(2020, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const X = Array.from({ length: 50 }, (_, i) => START_UTC_MS + i * DAY_MS);

const LAYOUT: Partial<Plotly.Layout> = {
    width: 800,
    height: 400,
    margin: { t: 30, b: 40, l: 40, r: 40 },
    xaxis: { type: "date" },
};

function makeData(seed: number): Partial<Plotly.Data>[] {
    return [{ type: "scatter", mode: "lines", x: X, y: X.map((_, i) => Math.sin((i + seed) / 5)) }];
}

/**
 * Browser-side harness for component-testing {@link TimeSeriesPlotWithMarker} with a real Plotly plot.
 *
 * - `window.__publishHover(ts)` publishes a hovered timestamp as another module (so the marker is
 *   the "external" hover), without going through the plot.
 * - `window.__webvizAfterPlotCount` counts `plotly_afterplot` events (forwarded to the caller's
 *   `onAfterPlot` by the wrapper). It is a plain counter, not React state, on purpose.
 * - `bump` changes the trace values (a real `Plotly.react` data update); `toggle-mounted`
 *   unmounts/remounts the whole wrapper (the `Plotly.purge` path).
 */
export function TimeSeriesPlotWithMarkerHarness(props: Props): React.JSX.Element {
    const hoverService = React.useMemo(() => new HoverService(), []);
    const [isMounted, setIsMounted] = React.useState(true);
    const [seed, setSeed] = React.useState(0);

    const data = React.useMemo(() => makeData(seed), [seed]);

    const handleAfterPlot = React.useCallback(function handleAfterPlot() {
        const holder = window as unknown as { __webvizAfterPlotCount?: number };
        holder.__webvizAfterPlotCount = (holder.__webvizAfterPlotCount ?? 0) + 1;
    }, []);

    React.useEffect(
        function exposeHoverPublisher() {
            const holder = window as unknown as { __publishHover?: (timestampUtcMs: number | null) => void };
            holder.__publishHover = function publishHover(timestampUtcMs) {
                hoverService.updateHoverValue(HoverTopic.TIMESTAMP, timestampUtcMs, "other-module");
            };
            return function removeHoverPublisher() {
                delete holder.__publishHover;
            };
        },
        [hoverService],
    );

    return (
        <div style={{ width: 800, height: 460 }}>
            <button data-testid="bump" onClick={() => setSeed((v) => v + 1)}>
                bump
            </button>
            <button data-testid="toggle-mounted" onClick={() => setIsMounted((v) => !v)}>
                toggle-mounted
            </button>
            <div data-testid="seed">{seed}</div>

            <div style={{ width: 800, height: 400 }}>
                {isMounted && (
                    <TimeSeriesPlotWithMarker
                        data={data}
                        layout={LAYOUT}
                        onAfterPlot={handleAfterPlot}
                        activeTimestampUtcMs={props.activeTimestampUtcMs}
                        hoverService={hoverService}
                        moduleInstanceId="this-module"
                    />
                )}
            </div>
        </div>
    );
}
