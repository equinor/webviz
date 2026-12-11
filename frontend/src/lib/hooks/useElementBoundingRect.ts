import React from "react";

import { domRectsAreEqual } from "@lib/utils/geometry";
import { elementIsVisible } from "@lib/utils/htmlElementUtils";

export function useElementBoundingRect(ref: React.RefObject<HTMLElement | SVGSVGElement>): DOMRect {
    const [rect, setRect] = React.useState<DOMRect>(() => new DOMRect(0, 0, 0, 0));

    React.useEffect(
        function onMountEffect() {
            let isHidden = false;
            let currentRect = new DOMRect(0, 0, 0, 0);
            let intersectionObserver: IntersectionObserver | null = null;
            let clippedRetryTimeout: ReturnType<typeof setTimeout> | undefined;

            function disconnectMoveObserver() {
                clearTimeout(clippedRetryTimeout);
                intersectionObserver?.disconnect();
                intersectionObserver = null;
            }

            // Detects the element moving away from `observedRect`, also when the move is caused by other elements
            // (e.g. a sibling growing). The root (the viewport) is shrunk to the element's own rect, so any move lowers
            // the visible ratio below the threshold and triggers a new measurement. Same technique as floating-ui's
            // `autoUpdate` with `layoutShift`.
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
                                // Entirely clipped (e.g. scrolled out of its container), so a move cannot be observed.
                                // Retry later rather than on every frame.
                                clippedRetryTimeout = setTimeout(() => measureAndObserveMoves(1e-7), 1000);
                            } else {
                                // Partly clipped: watch for changes of the currently visible part instead
                                measureAndObserveMoves(ratio);
                            }
                            return;
                        }

                        if (ratio === 1 && !domRectsAreEqual(observedRect, element.getBoundingClientRect())) {
                            measureAndObserveMoves();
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
        [ref],
    );

    return rect;
}
