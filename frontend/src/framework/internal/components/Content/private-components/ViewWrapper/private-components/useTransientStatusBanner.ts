import React from "react";

import { isEqual } from "lodash-es";

import type { StatusEntry } from "@framework/internal/ModuleInstanceStatusManager";

const MS_PER_CHARACTER = 40;
// Long texts are truncated in the banner and shown in full in its tooltip, so reading time beyond this doesn't help
const MAX_TIMEOUT_MS = 15000;

export type TransientStatusBannerOptions = {
    /** Statuses that can be announced. Must be reference stable while unchanged */
    activeEntries: readonly StatusEntry[];
    isLoading: boolean;
    isVisible: boolean;
    /** The banner is shown at least this long, longer for long texts (up to 15 s) */
    minTimeoutMs: number;
    /** The banner text, used to make the timeout longer for long texts */
    makeText: (entries: readonly StatusEntry[]) => string;
    /** When the banner times out, it flies to this element, e.g. the status indicator in the header */
    flightTargetRef?: React.RefObject<HTMLElement | null>;
};

export type TransientStatusBanner = {
    /** The statuses the banner announces. Empty while no banner is shown */
    entries: readonly StatusEntry[];
    bannerRef: React.RefObject<HTMLDivElement>;
    countdownRef: React.RefObject<HTMLDivElement>;
    /** Hides the banner without waiting for the countdown, flying it to the flight target like a timeout does */
    dismiss: () => void;
    /** Each reason pauses independently; the countdown resumes when no reason is left */
    pauseCountdown: (reason: BannerPauseReason) => void;
    resumeCountdown: (reason: BannerPauseReason) => void;
};

/** Reasons the banner's user can pause the countdown for: pointer hover, or keyboard focus within the banners */
export type BannerPauseReason = "hover" | "focus";

// The countdown runs only while there is no reason to pause it
type CountdownPauseReason = BannerPauseReason | "windowInactive" | "hidden";

/**
 * Announces new statuses in a banner that hides itself after a timeout, shown as a countdown bar.
 * Statuses are only announced when they first appear - re-renders with the same statuses don't show the banner again.
 * Statuses appearing while the banner is shown are added to it, and restart the countdown.
 * Loading hides the banner without a flight. Statuses whose countdown hadn't finished are shown again after loading if
 * they're still active.
 * The countdown pauses while the banner is hovered or focused (`pauseCountdown`/`resumeCountdown`) and while the
 * window is inactive.
 */
export function useTransientStatusBanner(options: TransientStatusBannerOptions): TransientStatusBanner {
    const [entries, setEntries] = React.useState<readonly StatusEntry[]>([]);
    const [countdownRevision, setCountdownRevision] = React.useState(0);

    const bannerRef = React.useRef<HTMLDivElement>(null);
    const countdownRef = React.useRef<HTMLDivElement>(null);
    const hasInitialSnapshotRef = React.useRef(false);
    const previousIdentitiesRef = React.useRef<ReadonlySet<string>>(new Set());
    const shownIdentitiesRef = React.useRef<ReadonlySet<string>>(new Set());
    const pendingCountdownMsRef = React.useRef<number | null>(null);
    const countdownAnimationRef = React.useRef<Animation | null>(null);
    const flightAnimationRef = React.useRef<Animation | null>(null);
    const flightCleanupRef = React.useRef<(() => void) | null>(null);
    const pauseReasonsRef = React.useRef<Set<CountdownPauseReason>>(new Set());

    // Read in effects and callbacks without making them re-run when a new function is passed on every render
    const latestOptionsRef = React.useRef(options);
    latestOptionsRef.current = options;

    const applyPauseState = React.useCallback(function applyPauseState() {
        const animation = countdownAnimationRef.current;
        if (!animation) {
            return;
        }
        if (pauseReasonsRef.current.size > 0) {
            animation.pause();
        } else {
            animation.play();
        }
    }, []);

    React.useLayoutEffect(
        function pauseWhileHidden() {
            if (options.isVisible) {
                pauseReasonsRef.current.delete("hidden");
            } else {
                pauseReasonsRef.current.add("hidden");
            }
            applyPauseState();
        },
        [options.isVisible, applyPauseState],
    );

    const cancelFlight = React.useCallback(function cancelFlight() {
        flightAnimationRef.current?.cancel();
        flightCleanupRef.current?.();
        flightAnimationRef.current = null;
        flightCleanupRef.current = null;
    }, []);

    const hide = React.useCallback(
        function hide(withFlight: boolean) {
            // Nothing shown, or already leaving (the banner stays while it darkens before the flight)
            if (shownIdentitiesRef.current.size === 0) {
                return;
            }

            countdownAnimationRef.current?.cancel();
            countdownAnimationRef.current = null;
            pendingCountdownMsRef.current = null;
            shownIdentitiesRef.current = new Set();

            if (withFlight) {
                cancelFlight();
                const flight = makeBannerFlight(
                    bannerRef.current,
                    countdownRef.current,
                    latestOptionsRef.current.flightTargetRef?.current ?? null,
                );
                if (flight) {
                    flightAnimationRef.current = flight.animation;
                    flightCleanupRef.current = flight.cleanup;
                    flight.animation.onfinish = cancelFlight;
                    // The darkened block covers the banner now. Not called if new statuses cancel the flight
                    flight.darkening.onfinish = function removeDarkenedBanner() {
                        setEntries([]);
                    };
                    return;
                }
            }

            setEntries([]);
        },
        [cancelFlight],
    );

    const clearBannerWhileLoading = React.useCallback(
        function clearBannerWhileLoading() {
            // Statuses whose countdown didn't finish aren't seen yet: if still active after loading, they're shown again
            const interruptedIdentities = shownIdentitiesRef.current;
            if (interruptedIdentities.size > 0) {
                previousIdentitiesRef.current = new Set(
                    Array.from(previousIdentitiesRef.current).filter(
                        (identity) => !interruptedIdentities.has(identity),
                    ),
                );
                shownIdentitiesRef.current = new Set();
            }

            countdownAnimationRef.current?.cancel();
            countdownAnimationRef.current = null;
            pendingCountdownMsRef.current = null;
            cancelFlight();
            // Called from trackNewStatuses when loading starts, which is external state
            // eslint-disable-next-line @eslint-react/set-state-in-effect
            setEntries((previous) => (previous.length === 0 ? previous : []));
        },
        [cancelFlight],
    );

    const { activeEntries, isLoading, isVisible } = options;

    React.useEffect(
        function trackNewStatuses() {
            if (!hasInitialSnapshotRef.current) {
                previousIdentitiesRef.current = new Set(
                    isVisible ? activeEntries.map((entry) => entry.identity) : [],
                );
                hasInitialSnapshotRef.current = true;
                if (!isLoading) {
                    return;
                }
            }

            // While loading, the final status is unknown, so hide the banner and wait for it
            if (isLoading) {
                clearBannerWhileLoading();
                return;
            }

            if (!isVisible) {
                const activeIdentities = new Set(activeEntries.map((entry) => entry.identity));
                previousIdentitiesRef.current = new Set(
                    Array.from(previousIdentitiesRef.current).filter((identity) => activeIdentities.has(identity)),
                );
                return;
            }

            const activeEntriesByIdentity = new Map(activeEntries.map((entry) => [entry.identity, entry]));
            const activeIdentities = new Set(activeEntriesByIdentity.keys());

            const newEntries = activeEntries.filter((entry) => !previousIdentitiesRef.current.has(entry.identity));
            previousIdentitiesRef.current = activeIdentities;

            // Nothing to show or update; also keeps a leaving banner until its darkening has finished
            if (newEntries.length === 0 && shownIdentitiesRef.current.size === 0) {
                return;
            }

            // New statuses are added to the announced ones, and announced statuses that resolved are removed
            const nextShownIdentities = new Set([
                ...Array.from(shownIdentitiesRef.current).filter((identity) => activeIdentities.has(identity)),
                ...newEntries.map((entry) => entry.identity),
            ]);
            shownIdentitiesRef.current = nextShownIdentities;

            const nextEntries = Array.from(nextShownIdentities).flatMap((identity) => {
                const entry = activeEntriesByIdentity.get(identity);
                return entry ? [entry] : [];
            });
            // Reflects new statuses, and removes ones that resolved before the timeout
            // eslint-disable-next-line @eslint-react/set-state-in-effect
            setEntries((previous) => (isEqual(previous, nextEntries) ? previous : nextEntries));

            if (newEntries.length === 0) {
                if (nextShownIdentities.size === 0) {
                    countdownAnimationRef.current?.cancel();
                    countdownAnimationRef.current = null;
                }
                return;
            }

            cancelFlight();
            const { minTimeoutMs, makeText } = latestOptionsRef.current;
            pendingCountdownMsRef.current = Math.min(
                MAX_TIMEOUT_MS,
                Math.max(minTimeoutMs, makeText(nextEntries).length * MS_PER_CHARACTER),
            );
            // Starts the countdown once the banner with its countdown bar is rendered
            // eslint-disable-next-line @eslint-react/set-state-in-effect
            setCountdownRevision((previous) => previous + 1);
        },
        [activeEntries, isLoading, isVisible, cancelFlight, clearBannerWhileLoading],
    );

    React.useEffect(
        function startCountdown() {
            const durationMs = pendingCountdownMsRef.current;
            const countdown = countdownRef.current;
            if (durationMs === null || !countdown) {
                return;
            }
            pendingCountdownMsRef.current = null;

            countdownAnimationRef.current?.cancel();
            const animation = countdown.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
                duration: durationMs,
                easing: "linear",
                fill: "forwards",
            });
            animation.onfinish = function handleCountdownFinished() {
                countdownAnimationRef.current = null;
                hide(true);
            };
            countdownAnimationRef.current = animation;
            applyPauseState();
        },
        [countdownRevision, hide, applyPauseState],
    );

    React.useEffect(
        function pauseWhileWindowInactive() {
            function setWindowInactive(isInactive: boolean) {
                if (isInactive) {
                    pauseReasonsRef.current.add("windowInactive");
                } else {
                    pauseReasonsRef.current.delete("windowInactive");
                }
                applyPauseState();
            }

            function handleBlur() {
                setWindowInactive(true);
            }

            function handleFocus() {
                setWindowInactive(false);
            }

            setWindowInactive(!document.hasFocus());
            window.addEventListener("blur", handleBlur);
            window.addEventListener("focus", handleFocus);
            return function removeWindowListeners() {
                window.removeEventListener("blur", handleBlur);
                window.removeEventListener("focus", handleFocus);
            };
        },
        [applyPauseState],
    );

    React.useEffect(
        function cleanUpOnUnmount() {
            return function cleanUp() {
                countdownAnimationRef.current?.cancel();
                countdownAnimationRef.current = null;
                cancelFlight();
                hasInitialSnapshotRef.current = false;
                previousIdentitiesRef.current = new Set();
                shownIdentitiesRef.current = new Set();
                pendingCountdownMsRef.current = null;
            };
        },
        [cancelFlight],
    );

    const dismiss = React.useCallback(
        function dismiss() {
            hide(true);
        },
        [hide],
    );

    const pauseCountdown = React.useCallback(
        function pauseCountdown(reason: BannerPauseReason) {
            pauseReasonsRef.current.add(reason);
            applyPauseState();
        },
        [applyPauseState],
    );

    const resumeCountdown = React.useCallback(
        function resumeCountdown(reason: BannerPauseReason) {
            pauseReasonsRef.current.delete(reason);
            applyPauseState();
        },
        [applyPauseState],
    );

    return { entries, bannerRef, countdownRef, dismiss, pauseCountdown, resumeCountdown };
}

// The flying block first fades in over the banner, turning it into the countdown bar's colour, then flies
const FLIGHT_DARKEN_MS = 400;
const FLIGHT_MS = 850;
// Many keyframes, since the content's counter-scaling only matches the block's scaling exactly at keyframes
const FLIGHT_KEYFRAME_COUNT = 30;
const FLIGHT_LINE_OPACITY = 0.85;

function makeBannerFlight(
    source: HTMLElement | null,
    colorSource: HTMLElement | null,
    target: HTMLElement | null,
): { animation: Animation; darkening: Animation; cleanup: () => void } | null {
    if (!source || !target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return null;
    }

    const layer = target.closest<HTMLElement>("[data-status-layer]");
    const targetButton = target.closest<HTMLButtonElement>("button");
    if (!layer || !targetButton) {
        return null;
    }
    const button = targetButton;

    const sourceRect = source.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();
    if (
        sourceRect.width === 0 ||
        sourceRect.height === 0 ||
        targetRect.width === 0 ||
        targetRect.height === 0 ||
        layerRect.width === 0 ||
        layerRect.height === 0
    ) {
        return null;
    }

    // A simplified banner (block, white icon, text placeholder) instead of a clone of the banner: nothing to repaint while it flies
    const pill = document.createElement("div");
    pill.setAttribute("aria-hidden", "true");
    Object.assign(pill.style, {
        position: "absolute",
        top: `${sourceRect.top - layerRect.top}px`,
        left: `${sourceRect.left - layerRect.left}px`,
        width: `${sourceRect.width}px`,
        height: `${sourceRect.height}px`,
        margin: "0",
        zIndex: "calc(var(--z-overlay) + 1)",
        pointerEvents: "none",
        overflow: "hidden",
        backgroundColor: window.getComputedStyle(colorSource ?? source).backgroundColor,
        transformOrigin: "top left",
        willChange: "opacity, transform",
    });
    const flightContent = makeFlightContent(source, sourceRect);
    if (flightContent) {
        pill.append(flightContent.content);
    }
    layer.append(pill);

    const highlightClasses = ["relative", "z-toast", "rounded-sm"];
    const addedHighlightClasses = highlightClasses.filter((className) => !button.classList.contains(className));
    button.classList.add(...highlightClasses);

    const deltaX = targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2);
    const deltaY = targetRect.top + targetRect.height / 2 - (sourceRect.top + sourceRect.height / 2);
    const controlX = deltaX * 0.5;
    const controlY = deltaY * 0.5 - Math.max(96, sourceRect.height * 2.5);
    const keyframes: Keyframe[] = [];
    const contentKeyframes: Keyframe[] = [];
    for (let index = 0; index < FLIGHT_KEYFRAME_COUNT; index++) {
        const progress = index / (FLIGHT_KEYFRAME_COUNT - 1);
        const inverseProgress = 1 - progress;
        const centerX = 2 * inverseProgress * progress * controlX + progress ** 2 * deltaX;
        const centerY = 2 * inverseProgress * progress * controlY + progress ** 2 * deltaY;
        const widthProgress = progress ** 0.65;
        const heightProgress = progress ** 1.7;
        const width = sourceRect.width + (targetRect.width - sourceRect.width) * widthProgress;
        const height = sourceRect.height + (targetRect.height - sourceRect.height) * heightProgress;
        const translateX = centerX + (sourceRect.width - width) / 2;
        const translateY = centerY + (sourceRect.height - height) / 2;
        const scaleX = width / sourceRect.width;
        const scaleY = height / sourceRect.height;

        // Only transform and opacity, so the browser can run the flight off the main thread
        keyframes.push({
            transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
            opacity: Math.max(0, 1 - (progress - 0.8) / 0.2),
            offset: progress,
        });

        if (flightContent) {
            // Where the icon should be, relative to the block's original position: it moves from its place in the
            // banner to the block's center, so it lands on the target
            const { left, top, iconWidth, iconHeight } = flightContent;
            const iconOffsetX = left + iconWidth / 2 - sourceRect.width / 2;
            const iconOffsetY = top + iconHeight / 2 - sourceRect.height / 2;
            const iconLeft = sourceRect.width / 2 + centerX + iconOffsetX * (1 - widthProgress) - iconWidth / 2;
            const iconTop = sourceRect.height / 2 + centerY + iconOffsetY * (1 - heightProgress) - iconHeight / 2;

            // Undoes the block's uneven scaling, so the content keeps its shape
            const contentTranslateX = (iconLeft - translateX) / scaleX - left;
            const contentTranslateY = (iconTop - translateY) / scaleY - top;
            contentKeyframes.push({
                transform: `translate(${contentTranslateX}px, ${contentTranslateY}px) scale(${1 / scaleX}, ${1 / scaleY})`,
                offset: progress,
            });
        }
    }
    const darkening = pill.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FLIGHT_DARKEN_MS,
        easing: "linear",
        fill: "forwards",
    });
    // No backwards fill, so the darkening applies until the flight starts
    const flightTiming: KeyframeAnimationOptions = {
        delay: FLIGHT_DARKEN_MS,
        duration: FLIGHT_MS,
        easing: "ease-in-out",
        fill: "forwards",
    };
    const animation = pill.animate(keyframes, flightTiming);
    if (flightContent) {
        // Same timing and keyframe offsets as the block, so the counter-scaling matches it
        flightContent.content.animate(contentKeyframes, flightTiming);
        flightContent.line?.animate([{ opacity: FLIGHT_LINE_OPACITY }, { opacity: 0 }], {
            delay: FLIGHT_DARKEN_MS,
            duration: FLIGHT_MS * 0.4,
            easing: "ease-in",
            fill: "forwards",
        });
    }
    const iconAnimation = target.animate(
        [
            { transform: "scale(1)", offset: 0 },
            { transform: "scale(1)", offset: 0.65 },
            { transform: "scale(1.12)", offset: 0.88 },
            { transform: "scale(1)", offset: 1 },
        ],
        { delay: FLIGHT_DARKEN_MS, duration: FLIGHT_MS, easing: "cubic-bezier(0.35, 0, 0.65, 1)" },
    );
    function cleanup() {
        darkening.cancel();
        pill.remove();
        iconAnimation.cancel();
        for (const className of addedHighlightClasses) {
            button.classList.remove(className);
        }
    }
    return { animation, darkening, cleanup };
}

type FlightContent = {
    /** Holds the icon and the line, positioned where the banner's icon is */
    content: HTMLElement;
    line: HTMLElement | null;
    left: number;
    top: number;
    iconWidth: number;
    iconHeight: number;
};

/**
 * A white copy of the banner's status icon, followed by a white line as placeholder for the text.
 */
function makeFlightContent(source: HTMLElement, sourceRect: DOMRect): FlightContent | null {
    const sourceIcon = source.querySelector<SVGElement>("[data-banner-flight-icon] svg");
    if (!sourceIcon) {
        return null;
    }
    const iconRect = sourceIcon.getBoundingClientRect();
    if (iconRect.width === 0 || iconRect.height === 0) {
        return null;
    }

    const left = iconRect.left - sourceRect.left;
    const top = iconRect.top - sourceRect.top;
    const content = document.createElement("div");
    Object.assign(content.style, {
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        height: `${iconRect.height}px`,
        display: "flex",
        alignItems: "center",
        transformOrigin: "top left",
        willChange: "transform",
    });

    const icon = sourceIcon.cloneNode(true) as SVGElement;
    Object.assign(icon.style, {
        width: `${iconRect.width}px`,
        height: `${iconRect.height}px`,
        flexShrink: "0",
        color: "white",
    });
    content.append(icon);

    let line: HTMLElement | null = null;
    const textRect = source.querySelector("[data-banner-flight-text]")?.getBoundingClientRect();
    if (textRect && textRect.width > 0) {
        line = document.createElement("div");
        Object.assign(line.style, {
            marginLeft: `${Math.max(0, textRect.left - iconRect.right)}px`,
            width: `${textRect.width}px`,
            height: `${Math.max(2, Math.round(textRect.height * 0.3))}px`,
            flexShrink: "0",
            borderRadius: "9999px",
            backgroundColor: "white",
            opacity: `${FLIGHT_LINE_OPACITY}`,
        });
        content.append(line);
    }

    return { content, line, left, top, iconWidth: iconRect.width, iconHeight: iconRect.height };
}
