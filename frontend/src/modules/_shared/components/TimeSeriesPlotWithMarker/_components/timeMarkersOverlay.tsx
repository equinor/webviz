import React from "react";

import type { PlotlyHTMLElement } from "plotly.js";

import type { HoverService } from "@framework/HoverService";
import { HoverTopic, useHoverValue } from "@framework/HoverService";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";

export type TimeMarkersOverlayProps = {
    activeTimestampUtcMs?: number | null;
    hoverService: HoverService;
    moduleInstanceId: string;
};

/**
 * Imperative handle for feeding Plotly lifecycle events to the overlay, so that only the overlay
 * re-renders when the plot geometry changes
 */
export type TimeMarkersOverlayHandle = {
    setGraphDiv(graphDiv: PlotlyHTMLElement | null): void;
    notifyGeometryChanged(): void;
};

// Private Plotly API: the fields below are not part of the public typings
type PlotlyAxis = { _offset: number; _length: number; d2p: (value: number) => number };
type PlotlyDivWithInternals = PlotlyHTMLElement & {
    _fullLayout?: { _plots?: Record<string, { xaxis: PlotlyAxis; yaxis: PlotlyAxis }> };
};

type SubplotArea = {
    key: string;
    left: number;
    right: number;
    top: number;
    bottom: number;
    timestampToPx: (timestampUtcMs: number) => number;
};

type MarkerSpec = {
    key: string;
    timestampUtcMs: number;
    lineColor: string;
    lineWidthPx: number;
    badgeBgColor: string;
    badgeTextColor: string;
    badgeBorderColor: string;
};

const APPROX_CHAR_WIDTH_PX = 7;
const BADGE_HORIZONTAL_PADDING_PX = 8;
const BADGE_HEIGHT_PX = 22;
const BADGE_CORNER_RADIUS_PX = 5;
// Distance from the subplot's bottom edge to the center of the tick label row
// (Plotly defaults: 5px tick length + half of a 12px font)
const BADGE_CENTER_OFFSET_BELOW_PX = 9;

const ACTIVE_COLOR = "black";
const HOVER_COLOR = "rgba(107, 114, 128, 0.8)";
const EXTERNAL_HOVER_COLOR = "rgba(220, 38, 38, 0.9)";

/**
 * Keeps a badge fully inside the plot area by clamping its center position
 */
export function clampBadgeCenterPx(
    centerPx: number,
    halfWidthPx: number,
    areaLeftPx: number,
    areaRightPx: number,
): number {
    const minCenterPx = areaLeftPx + halfWidthPx;
    const maxCenterPx = areaRightPx - halfWidthPx;
    if (minCenterPx > maxCenterPx) {
        return (areaLeftPx + areaRightPx) / 2;
    }
    return Math.min(Math.max(centerPx, minCenterPx), maxCenterPx);
}

function getSubplotAreas(graphDiv: PlotlyHTMLElement): SubplotArea[] {
    const plots = (graphDiv as PlotlyDivWithInternals)._fullLayout?._plots;
    if (!plots) {
        return [];
    }

    const areas: SubplotArea[] = [];
    for (const [key, { xaxis, yaxis }] of Object.entries(plots)) {
        if (!xaxis || !yaxis || typeof xaxis.d2p !== "function") {
            continue;
        }

        const left = graphDiv.offsetLeft + xaxis._offset;
        const top = graphDiv.offsetTop + yaxis._offset;
        areas.push({
            key,
            left,
            right: left + xaxis._length,
            top,
            bottom: top + yaxis._length,
            timestampToPx: function timestampToPx(timestampUtcMs: number) {
                return left + xaxis.d2p(timestampUtcMs);
            },
        });
    }
    return areas;
}

function makeMarkerSpecs(
    activeTimestampUtcMs: number | null | undefined,
    hoveredTimestampUtcMs: number | null,
    isHoverExternal: boolean,
): MarkerSpec[] {
    const markers: MarkerSpec[] = [];

    if (activeTimestampUtcMs !== null && activeTimestampUtcMs !== undefined) {
        markers.push({
            key: "active",
            timestampUtcMs: activeTimestampUtcMs,
            lineColor: ACTIVE_COLOR,
            lineWidthPx: 2,
            badgeBgColor: ACTIVE_COLOR,
            badgeTextColor: "white",
            badgeBorderColor: ACTIVE_COLOR,
        });
    }

    if (hoveredTimestampUtcMs !== null && hoveredTimestampUtcMs !== activeTimestampUtcMs) {
        const hoverColor = isHoverExternal ? EXTERNAL_HOVER_COLOR : HOVER_COLOR;
        markers.push({
            key: "hover",
            timestampUtcMs: hoveredTimestampUtcMs,
            lineColor: hoverColor,
            lineWidthPx: 1,
            badgeBgColor: isHoverExternal ? "white" : hoverColor,
            badgeTextColor: isHoverExternal ? hoverColor : "white",
            badgeBorderColor: hoverColor,
        });
    }

    return markers;
}

/**
 * Draws vertical time markers (line and badge) per subplot as HTML on top of a Plotly plot.
 *
 * Markers in the Plotly layout (shapes/annotations) make Plotly recalculate all traces on every change,
 * which is very expensive for plots with many traces. This overlay is positioned from the axis scale
 * instead, and only re-renders itself when the hover value or the plot geometry changes.
 *
 * The graph div and geometry changes are fed in through the imperative handle, from react-plotly's
 * event props. The overlay never subscribes to the graph div itself, as react-plotly owns its event
 * emitter and `Plotly.purge` removes it on unmount.
 */
export const TimeMarkersOverlay = React.forwardRef<TimeMarkersOverlayHandle, TimeMarkersOverlayProps>(
    function TimeMarkersOverlay(props, ref): React.ReactNode {
        const { activeTimestampUtcMs, hoverService, moduleInstanceId } = props;

        const hoveredTimestampUtcMs = useHoverValue(HoverTopic.TIMESTAMP, hoverService, moduleInstanceId);
        const isHoverExternal = hoverService.getLastHoveredModule() !== moduleInstanceId;

        const [graphDiv, setGraphDiv] = React.useState<PlotlyHTMLElement | null>(null);

        // Only used to re-render, the geometry itself is read from the graph div during render
        const [, rerenderOnGeometryChange] = React.useReducer((version: number) => version + 1, 0);

        React.useImperativeHandle(
            ref,
            function makeTimeMarkersOverlayHandle() {
                return { setGraphDiv, notifyGeometryChanged: rerenderOnGeometryChange };
            },
            [],
        );

        if (!graphDiv) {
            return null;
        }

        const markers = makeMarkerSpecs(activeTimestampUtcMs, hoveredTimestampUtcMs, isHoverExternal);
        const visibleMarkers: { area: SubplotArea; marker: MarkerSpec; px: number }[] = [];
        for (const area of getSubplotAreas(graphDiv)) {
            for (const marker of markers) {
                const px = area.timestampToPx(marker.timestampUtcMs);
                if (Number.isFinite(px) && px >= area.left && px <= area.right) {
                    visibleMarkers.push({ area, marker, px });
                }
            }
        }

        // Lines are rendered before badges, so the badges are drawn on top of the lines
        return (
            <div
                data-testid="time-markers-overlay"
                className="pointer-events-none absolute inset-0 overflow-hidden dark:filter-[invert(85%)_hue-rotate(180deg)]"
            >
                {visibleMarkers.map(({ area, marker, px }) => (
                    <div
                        key={`line-${area.key}-${marker.key}`}
                        data-testid={`time-marker-line-${marker.key}`}
                        className="absolute"
                        style={{
                            left: px - marker.lineWidthPx / 2,
                            top: area.top,
                            height: area.bottom - area.top,
                            borderLeft: `${marker.lineWidthPx}px dotted ${marker.lineColor}`,
                        }}
                    />
                ))}
                {visibleMarkers.map(({ area, marker, px }) => {
                    const text = timestampUtcMsToCompactIsoString(marker.timestampUtcMs);
                    const halfWidthPx = (text.length * APPROX_CHAR_WIDTH_PX) / 2 + BADGE_HORIZONTAL_PADDING_PX;
                    const centerPx = clampBadgeCenterPx(px, halfWidthPx, area.left, area.right);
                    const centerYPx = area.bottom + BADGE_CENTER_OFFSET_BELOW_PX;

                    return (
                        <div
                            key={`badge-${area.key}-${marker.key}`}
                            className="text-body-xs absolute flex items-center justify-center whitespace-nowrap"
                            style={{
                                left: centerPx - halfWidthPx,
                                top: centerYPx - BADGE_HEIGHT_PX / 2,
                                width: halfWidthPx * 2,
                                height: BADGE_HEIGHT_PX,
                                borderRadius: BADGE_CORNER_RADIUS_PX,
                                border: `1px solid ${marker.badgeBorderColor}`,
                                backgroundColor: marker.badgeBgColor,
                                color: marker.badgeTextColor,
                            }}
                        >
                            {text}
                        </div>
                    );
                })}
            </div>
        );
    },
);
