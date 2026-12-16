import React from "react";

import type { ClippedMoveCheckInterval } from "@lib/hooks/useElementBoundingRect";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";

type ElementBoundingRectHarnessProps = {
    initialSpacerHeightPx?: number;
    moveByPx?: number;
    clippedMoveCheckInterval?: ClippedMoveCheckInterval;
};

/**
 * Renders a tracked 100px element below a spacer, inside a 400px container that clips its content. "move" changes
 * the spacer height by `moveByPx`, moving the element without changing its own style or the size of the document body.
 */
export function ElementBoundingRectHarness(props: ElementBoundingRectHarnessProps): React.ReactNode {
    const ref = React.useRef<HTMLDivElement>(null);
    const rect = useElementBoundingRect(ref, { clippedMoveCheckInterval: props.clippedMoveCheckInterval });
    const [spacerHeightPx, setSpacerHeightPx] = React.useState(props.initialSpacerHeightPx ?? 0);
    const moveByPx = props.moveByPx ?? 50;

    return (
        <div>
            <button
                type="button"
                data-testid="move"
                onClick={function handleMoveClick() {
                    setSpacerHeightPx((height) => height + moveByPx);
                }}
            >
                Move
            </button>
            <span data-testid="rect-y">{Math.round(rect.y)}</span>
            <div style={{ height: 400, overflow: "hidden" }}>
                <div style={{ height: spacerHeightPx }} />
                <div ref={ref} style={{ width: 100, height: 100 }} />
            </div>
        </div>
    );
}
