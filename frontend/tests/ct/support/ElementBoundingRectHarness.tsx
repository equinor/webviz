import React from "react";

import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";

/**
 * Renders a tracked element inside a fixed-size container. "move" grows a spacer above the element, moving it
 * without changing its own style or the size of the document body.
 */
export function ElementBoundingRectHarness(): React.ReactNode {
    const ref = React.useRef<HTMLDivElement>(null);
    const rect = useElementBoundingRect(ref);
    const [spacerHeightPx, setSpacerHeightPx] = React.useState(0);

    return (
        <div style={{ height: 400, overflow: "hidden" }}>
            <button
                type="button"
                data-testid="move"
                onClick={function handleMoveClick() {
                    setSpacerHeightPx((height) => height + 50);
                }}
            >
                Move
            </button>
            <span data-testid="rect-y">{Math.round(rect.y)}</span>
            <div style={{ height: spacerHeightPx }} />
            <div ref={ref} style={{ width: 100, height: 100 }} />
        </div>
    );
}
