import React from "react";

import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";

import { buildWaterfallPlot, type WaterfallGroupDecomposition } from "../utils/buildWaterfallPlot";

export type WaterfallPlotProps = {
    groups: WaterfallGroupDecomposition[];
    title: string;
    referenceLabel: string;
    comparisonLabel: string;
};

export function WaterfallPlot(props: WaterfallPlotProps): React.ReactNode {
    const plotDivRef = React.useRef<HTMLDivElement>(null);
    const plotDivBoundingRect = useElementBoundingRect(plotDivRef);

    const plots = buildWaterfallPlot(props.groups, {
        width: plotDivBoundingRect.width,
        height: plotDivBoundingRect.height,
        title: props.title,
        referenceLabel: props.referenceLabel,
        comparisonLabel: props.comparisonLabel,
    });

    return (
        <div ref={plotDivRef} className="min-h-0 flex-1 overflow-hidden">
            {plots}
        </div>
    );
}
