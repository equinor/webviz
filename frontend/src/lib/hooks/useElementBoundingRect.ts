import React from "react";

import { domRectsAreEqual } from "@lib/utils/geometry";
import { elementIsVisible } from "@lib/utils/htmlElementUtils";

/**
 * How often a clipped element is checked for moves that no observer reports (e.g. a sibling moving it by less than its
 * clipped amount): every animation frame, every 250 ms, every 1000 ms, or not at all. With "off", such a move is only
 * picked up by the next scroll, resize or style change.
 */
export type ClippedMoveCheckInterval = "frame" | "fast" | "normal" | "off";

export type UseElementBoundingRectOptions = {
    /** @default "normal" */
    clippedMoveCheckInterval?: ClippedMoveCheckInterval;
};

const CLIPPED_MOVE_CHECK_INTERVAL_MS = { fast: 250, normal: 1000 } as const;

// Observing a fully clipped element with this threshold reports as soon as any part of it becomes visible
const FULLY_CLIPPED_THRESHOLD = 1e-7;

export function useElementBoundingRect(
    ref: React.RefObject<HTMLElement | SVGSVGElement>,
    options?: UseElementBoundingRectOptions,
): DOMRect {
    const clippedMoveCheckInterval = options?.clippedMoveCheckInterval ?? "normal";
    const [rect, setRect] = React.useState<DOMRect>(() => new DOMRect(0, 0, 0, 0));

    React.useEffect(
        function onMountEffect() {
            let isHidden = false;
            let currentRect = new DOMRect(0, 0, 0, 0);
            let intersectionObserver: IntersectionObserver | null = null;
            let clippedMoveCheckTimeout: ReturnType<typeof setTimeout> | undefined;
            let clippedMoveCheckFrame: number | undefined;

            function stopClippedMoveCheck() {
                clearTimeout(clippedMoveCheckTimeout);
                if (clippedMoveCheckFrame !== undefined) {
                    cancelAnimationFrame(clippedMoveCheckFrame);
                }
                clippedMoveCheckTimeout = undefined;
                clippedMoveCheckFrame = undefined;
            }

            function disconnectMoveObserver() {
                stopClippedMoveCheck();
                intersectionObserver?.disconnect();
                intersectionObserver = null;
            }

            // A clipped element can move without its visible part changing, which no observer reports. While clipped,
            // its rect is therefore re-read periodically, and it is only re-measured (with a new observer) on change.
            function startClippedMoveCheck(element: HTMLElement | SVGSVGElement, observedRect: DOMRect) {
                function checkForMove() {
                    if (!domRectsAreEqual(observedRect, element.getBoundingClientRect())) {
                        measureAndObserveMoves();
                        return;
                    }
                    scheduleCheck();
                }

                function scheduleCheck() {
                    if (clippedMoveCheckInterval === "frame") {
                        clippedMoveCheckFrame = requestAnimationFrame(checkForMove);
                    } else if (clippedMoveCheckInterval !== "off") {
                        clippedMoveCheckTimeout = setTimeout(
                            checkForMove,
                            CLIPPED_MOVE_CHECK_INTERVAL_MS[clippedMoveCheckInterval],
                        );
                    }
                }

                scheduleCheck();
            }

            // Detects the element moving away from `observedRect`, also when the move is caused by other elements
            // (e.g. a sibling growing). The root (the viewport) is shrunk to the element's own rect, so any move lowers
            // the visible ratio below the threshold and triggers a new measurement. Same technique as floating-ui's
            // `autoUpdate` with `layoutShift`. For a clipped element this does not hold, see `startClippedMoveCheck`.
            function observeMoves(element: HTMLElement | SVGSVGElement, observedRect: DOMRect, threshold: number) {
                if (!observedRect.width || !observedRect.height) {
                    return;
                }

                const root = document.documentElement;
                const insetTop = Math.floor(observedRect.top);
                const insetRight = Math.floor(root.clientWidth - observedRect.right);
                const insetBottom = Math.floor(root.clientHeight - observedRect.bottom);
                const insetLeft = Math.floor(observedRect.left);

                // A new observer always reports once initially, even when nothing has changed
                let isInitialNotification = true;

                intersectionObserver = new IntersectionObserver(
                    function handleIntersectionChange(entries) {
                        const ratio = entries[0].intersectionRatio;
                        const wasInitialNotification = isInitialNotification;
                        isInitialNotification = false;

                        if (ratio !== threshold) {
                            if (!wasInitialNotification) {
                                measureAndObserveMoves();
                            } else if (ratio === 0) {
                                if (threshold === FULLY_CLIPPED_THRESHOLD) {
                                    // Entirely clipped (e.g. scrolled out of its container): this observer reports
                                    // when it becomes visible
                                    startClippedMoveCheck(element, observedRect);
                                } else {
                                    measureAndObserveMoves(FULLY_CLIPPED_THRESHOLD);
                                }
                            } else {
                                // Partly clipped: watch for changes of the currently visible part instead
                                measureAndObserveMoves(ratio);
                            }
                            return;
                        }

                        if (ratio === 1) {
                            if (!domRectsAreEqual(observedRect, element.getBoundingClientRect())) {
                                measureAndObserveMoves();
                            }
                        } else if (wasInitialNotification) {
                            // Partly clipped, observing the currently visible part
                            startClippedMoveCheck(element, observedRect);
                        }
                    },
                    {
                        root: document,
                        rootMargin: `${-insetTop}px ${-insetRight}px ${-insetBottom}px ${-insetLeft}px`,
                        threshold: Math.max(0, Math.min(1, threshold)) || 1,
                    },
                );
                intersectionObserver.observe(element);
            }

            function measureAndObserveMoves(threshold = 1) {
                disconnectMoveObserver();

                if (!ref.current) {
                    return;
                }

                const rect = ref.current.getBoundingClientRect();
                observeMoves(ref.current, rect, threshold);

                // If element is not visible do not change size as it might be expensive to render
                if (!isHidden && !elementIsVisible(ref.current)) {
                    isHidden = true;
                    return;
                }

                isHidden = false;

                if (domRectsAreEqual(currentRect, rect)) {
                    return;
                }

                currentRect = rect;
                // State is tracking a DOM element, so setting it from the effect (and observer callbacks) is intended
                setRect(rect);
            }

            function handlePotentialRectChange() {
                measureAndObserveMoves();
            }

            // Moves caused by other elements are detected by the intersection observer above. Resizes, scrolling and
            // changes of the element's own style can change its rect without a move, hence the other listeners.
            const resizeObserver = new ResizeObserver(handlePotentialRectChange);
            const mutationObserver = new MutationObserver(handlePotentialRectChange);
            window.addEventListener("resize", handlePotentialRectChange, true);
            window.addEventListener("scroll", handlePotentialRectChange, true);

            if (ref.current) {
                resizeObserver.observe(document.body);
                resizeObserver.observe(ref.current);
                mutationObserver.observe(ref.current, {
                    attributes: true,
                    subtree: false,
                    childList: false,
                    attributeFilter: ["style", "class"],
                });
                handlePotentialRectChange();
            }

            return function onUnmount() {
                resizeObserver.disconnect();
                disconnectMoveObserver();
                mutationObserver.disconnect();
                window.removeEventListener("resize", handlePotentialRectChange, true);
                window.removeEventListener("scroll", handlePotentialRectChange, true);
            };
        },
        [ref, clippedMoveCheckInterval],
    );

    return rect;
}
