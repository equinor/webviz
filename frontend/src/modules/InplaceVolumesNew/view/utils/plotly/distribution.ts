import type { ScatterData, ViolinData } from "plotly.js";

import { formatInplaceVolumesValue } from "@modules/_shared/InplaceVolumes/numberFormat";
import { computeStatistics } from "@modules/_shared/utils/math/statistics";
import {
    DIMMED_OPACITY,
    HIGHLIGHTED_SMALL_POINT_SIZE,
    getValuesOfHighlightedRealization,
    highlightPointsOfTrace,
    makeHighlightMarkerTrace,
} from "@modules/_shared/utils/plotly/realizationHighlight";

export type PlotlyDensityTracesOptions = {
    title: string;
    values: number[];
    realizations: number[];
    color: string;
    resultName: string;
    showRealizationPoints: boolean;
    showStatisticalMarkers: boolean;
    showStatisticalLabels: boolean;
    highlightedRealization: number | null;
};
export function makePlotlyDensityTraces({
    title,
    values,
    realizations,
    color,
    resultName,
    showRealizationPoints,
    showStatisticalMarkers,
    showStatisticalLabels,
    highlightedRealization,
}: PlotlyDensityTracesOptions): (Partial<ViolinData> | Partial<ScatterData>)[] {
    const data: (Partial<ViolinData> | Partial<ScatterData>)[] = [];
    const highlightedValues = getValuesOfHighlightedRealization(values, realizations, highlightedRealization);

    // The highlight belongs to the realization points, so nothing is highlighted or dimmed without them
    const isHighlightActive = showRealizationPoints && highlightedRealization !== null && highlightedValues.length > 0;

    const violinTrace: Partial<ViolinData> = {
        x: values,
        name: title,
        type: "violin",
        marker: { color },
        side: "positive",
        y0: 0,
        orientation: "h",
        spanmode: "hard",
        meanline: { visible: !showStatisticalMarkers },
        customdata: realizations,
        hovertemplate: `<b>${title}</b><br>Value: %{x}<br>Realization: %{customdata}<extra></extra>`,
        // KDE hovers ignore the template; they name the trace via hoverinfo, uncut for long case names.
        hoveron: "points+kde",
        hoverinfo: "x+name",
        hoverlabel: { namelength: -1 },
        points: showRealizationPoints ? "all" : false,
        pointpos: -0.3,
        jitter: 0.1,
    };
    if (showRealizationPoints) {
        highlightPointsOfTrace(violinTrace, realizations, highlightedRealization, {
            color,
            size: HIGHLIGHTED_SMALL_POINT_SIZE,
        });
    }
    data.push(violinTrace);

    if (showStatisticalMarkers) {
        data.push(
            createStatisticMarkersForDistribution(
                values,
                title,
                color,
                resultName,
                showStatisticalLabels,
                isHighlightActive ? DIMMED_OPACITY : 1,
            ),
        );
    }

    if (isHighlightActive && highlightedRealization !== null) {
        data.push(
            makeHighlightMarkerTrace({
                title,
                color,
                realization: highlightedRealization,
                x: highlightedValues,
                y: highlightedValues.map(() => 0),
            }),
        );
    }

    return data;
}

/**
 * Creates diamond markers at y≈0 for P10, Mean, and P90 on distribution plots.
 */
function createStatisticMarkersForDistribution(
    values: number[],
    title: string,
    color: string,
    resultName: string,
    showLabels: boolean,
    opacity: number,
): Partial<ScatterData> {
    const stats = computeStatistics(values);
    const { p10, p90, mean } = stats;

    const xValues = [p10, mean, p90];
    const labels = ["P10", "Mean", "P90"];
    const yValues = [0, 0, 0];

    return {
        x: xValues,
        y: yValues,
        type: "scatter" as const,
        mode: showLabels ? "text+markers" : "markers",
        marker: { color, size: 10, symbol: "x", opacity },
        showlegend: false,
        text: labels.map((label, i) => `${label}: ${formatInplaceVolumesValue(xValues[i])}`),
        textposition: "top center",
        textfont: showLabels ? { color: "black", size: 11 } : undefined,
        hovertemplate: xValues.map(
            (_, i) =>
                `<b>${title}</b><br><b>${labels[i]}</b><br>${resultName}: ${formatInplaceVolumesValue(xValues[i])}<extra></extra>`,
        ),
    };
}
