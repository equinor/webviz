import React from "react";

import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";

export type InplacePlotProps = {
    makePlots: (width: number, height: number) => React.ReactNode;
};

// Measures its own div, so that the measurement is attached whenever the plot is mounted, e.g. after a message
export function InplacePlot(props: InplacePlotProps): React.ReactNode {
    const plotDivRef = React.useRef<HTMLDivElement>(null);
    const plotDivBoundingRect = useElementBoundingRect(plotDivRef);

    return (
        <div ref={plotDivRef} className="min-h-0 flex-1 overflow-hidden">
            {props.makePlots(plotDivBoundingRect.width, plotDivBoundingRect.height)}
        </div>
    );
}
