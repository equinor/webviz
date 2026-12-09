import React from "react";

import {
    ModuleInstanceStatusManagerTopic,
    type ModuleInstanceStatusManager,
    type StatusEntry,
} from "@framework/internal/ModuleInstanceStatusManager";
import { useUserSettings } from "@framework/internal/providers/UserSettingsProvider";
import {
    makeActionRequiredText,
    makeDisplayedStatusEntries,
    makeStatusItems,
} from "@framework/internal/statusEntryUtils";
import type { ModuleInstance } from "@framework/ModuleInstance";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import type { Workbench } from "@framework/Workbench";
import { Button } from "@lib/components/Button";
import { Popover } from "@lib/components/Popover";
import { Tooltip } from "@lib/components/Tooltip";
import { Typography } from "@lib/components/Typography";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";
import { StatusOverview } from "./statusOverview";
import { useModuleSettingsNavigation } from "./useModuleSettingsNavigation";

type StatusBannersProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    warningStatusIconRef: React.RefObject<HTMLSpanElement>;
};

const DATA_STATUS_BANNER_MIN_TIMEOUT_MS = 5000;
const DATA_STATUS_BANNER_MS_PER_CHARACTER = 40;

export function StatusBanners(props: StatusBannersProps): React.ReactNode {
    const { settings, setShowStatusBanners } = useUserSettings();
    const { areSettingsVisible, openSettings } = useModuleSettingsNavigation(
        props.workbench,
        props.moduleInstance.getId(),
    );
    const statusManager = props.moduleInstance.getStatusManager();
    const statusEntries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);
    const isLoading = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.LOADING);
    const entries = React.useMemo(
        () => makeDisplayedStatusEntries(statusEntries, isLoading),
        [statusEntries, isLoading],
    );
    const actionRequired = entries.filter((entry) => entry.category === StatusCategory.ACTION_REQUIRED);
    const requestFailures = entries.filter((entry) => entry.category === StatusCategory.RETRYABLE_ERROR);
    const activeDataStatuses = React.useMemo(
        () =>
            entries.filter(
                (entry) => entry.category === StatusCategory.DATA_ERROR || entry.category === StatusCategory.WARNING,
            ),
        [entries],
    );
    const details = entries.filter((entry) => entry.category !== StatusCategory.ACTION_REQUIRED);

    const [transientDataStatuses, setTransientDataStatuses] = React.useState<StatusEntry[]>([]);
    const hasInitialStatusSnapshotRef = React.useRef(false);
    const previousDataStatusIdentitiesRef = React.useRef<ReadonlySet<string>>(new Set());
    const transientDataStatusIdentitiesRef = React.useRef<ReadonlySet<string>>(new Set());
    const previousCountdownIdentitiesRef = React.useRef<ReadonlySet<string>>(new Set());
    const warningBannerRef = React.useRef<HTMLDivElement>(null);
    const countdownRef = React.useRef<HTMLDivElement>(null);
    const timeoutRef = React.useRef<number | null>(null);
    const countdownDurationRef = React.useRef(DATA_STATUS_BANNER_MIN_TIMEOUT_MS);
    const countdownAnimationRef = React.useRef<Animation | null>(null);
    const flightAnimationRef = React.useRef<Animation | null>(null);
    const flightCleanupRef = React.useRef<(() => void) | null>(null);

    React.useEffect(
        function trackNewDataStatuses() {
            const activeEntriesByIdentity = new Map(activeDataStatuses.map((entry) => [entry.identity, entry]));
            const activeIdentities = new Set(activeEntriesByIdentity.keys());
            if (!hasInitialStatusSnapshotRef.current) {
                if (isLoading) {
                    return;
                }
                previousDataStatusIdentitiesRef.current = activeIdentities;
                hasInitialStatusSnapshotRef.current = true;
                return;
            }

            if (isLoading) {
                return;
            }

            const newEntries = activeDataStatuses.filter(
                (entry) => !previousDataStatusIdentitiesRef.current.has(entry.identity),
            );
            previousDataStatusIdentitiesRef.current = activeIdentities;

            if (!settings.showStatusBanners) {
                if (timeoutRef.current !== null) {
                    window.clearTimeout(timeoutRef.current);
                    timeoutRef.current = null;
                }
                transientDataStatusIdentitiesRef.current = new Set();
                // Clear pending transient banners when the global preference is disabled.
                // eslint-disable-next-line @eslint-react/set-state-in-effect
                setTransientDataStatuses([]);
                return;
            }

            const nextTransientIdentities =
                newEntries.length > 0
                    ? new Set(newEntries.map((entry) => entry.identity))
                    : new Set(
                          Array.from(transientDataStatusIdentitiesRef.current).filter((identity) =>
                              activeIdentities.has(identity),
                          ),
                      );
            transientDataStatusIdentitiesRef.current = nextTransientIdentities;
            const nextTransientStatuses = Array.from(nextTransientIdentities).flatMap((identity) => {
                const entry = activeEntriesByIdentity.get(identity);
                return entry ? [entry] : [];
            });
            // Reflect new statuses and remove ones that resolved before their timeout.
            // eslint-disable-next-line @eslint-react/set-state-in-effect
            setTransientDataStatuses(nextTransientStatuses);

            if (newEntries.length === 0) {
                if (nextTransientIdentities.size === 0 && timeoutRef.current !== null) {
                    window.clearTimeout(timeoutRef.current);
                    timeoutRef.current = null;
                }
                return;
            }

            if (timeoutRef.current !== null) {
                window.clearTimeout(timeoutRef.current);
            }
            const bannerSummary = makeNewDataStatusSummary(nextTransientStatuses, statusManager);
            const timeoutDuration = Math.max(
                DATA_STATUS_BANNER_MIN_TIMEOUT_MS,
                bannerSummary.length * DATA_STATUS_BANNER_MS_PER_CHARACTER,
            );
            countdownDurationRef.current = timeoutDuration;
            flightAnimationRef.current?.cancel();
            flightCleanupRef.current?.();
            flightAnimationRef.current = null;
            flightCleanupRef.current = null;
            timeoutRef.current = window.setTimeout(function handleDataStatusTimeout() {
                timeoutRef.current = null;
                if (transientDataStatusIdentitiesRef.current.size > 0) {
                    const flight = makeBannerFlight(warningBannerRef.current, props.warningStatusIconRef.current);
                    if (flight) {
                        flightAnimationRef.current = flight.animation;
                        flightCleanupRef.current = flight.cleanup;
                        flight.animation.onfinish = function removeBannerFlight() {
                            flight.cleanup();
                            flightAnimationRef.current = null;
                            flightCleanupRef.current = null;
                        };
                    }
                }
                transientDataStatusIdentitiesRef.current = new Set();
                setTransientDataStatuses([]);
            }, timeoutDuration);
        },
        [activeDataStatuses, isLoading, props.warningStatusIconRef, settings.showStatusBanners, statusManager],
    );

    React.useEffect(
        function animateCountdownBar() {
            const currentIdentities = new Set(transientDataStatuses.map((entry) => entry.identity));
            const hasNewStatuses = Array.from(currentIdentities).some(
                (identity) => !previousCountdownIdentitiesRef.current.has(identity),
            );
            previousCountdownIdentitiesRef.current = currentIdentities;

            if (currentIdentities.size === 0) {
                countdownAnimationRef.current?.cancel();
                countdownAnimationRef.current = null;
                return;
            }
            if (!hasNewStatuses) {
                return;
            }

            const countdown = countdownRef.current;
            if (!countdown) {
                return;
            }
            countdownAnimationRef.current?.cancel();
            countdownAnimationRef.current = countdown.animate(
                [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
                {
                    duration: countdownDurationRef.current,
                    easing: "linear",
                    fill: "forwards",
                },
            );
        },
        [transientDataStatuses],
    );

    React.useEffect(function cleanUpBannerTimeoutAndFlight() {
        return function cleanUp() {
            if (timeoutRef.current !== null) {
                window.clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
            countdownAnimationRef.current?.cancel();
            flightAnimationRef.current?.cancel();
            flightCleanupRef.current?.();
            countdownAnimationRef.current = null;
            flightAnimationRef.current = null;
            flightCleanupRef.current = null;
            previousDataStatusIdentitiesRef.current = new Set();
            hasInitialStatusSnapshotRef.current = false;
            transientDataStatusIdentitiesRef.current = new Set();
            previousCountdownIdentitiesRef.current = new Set();
        };
    }, []);

    const hasVisibleBanners =
        actionRequired.length > 0 || requestFailures.length > 0 || transientDataStatuses.length > 0;
    if (!settings.showStatusBanners || !hasVisibleBanners) {
        return null;
    }

    function hideBanners() {
        if (timeoutRef.current !== null) {
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        transientDataStatusIdentitiesRef.current = new Set();
        setTransientDataStatuses([]);
        setShowStatusBanners(false);
    }

    function retryAll() {
        statusManager.retryAll();
    }

    const transientSummary = makeNewDataStatusSummary(transientDataStatuses, statusManager);

    return (
        <div className="z-overlay absolute top-0 max-h-full w-full overflow-y-auto select-none">
            {actionRequired.length > 0 && (
                <Banner
                    category={StatusCategory.ACTION_REQUIRED}
                    text={makeActionRequiredText(actionRequired.length)}
                    onHide={hideBanners}
                >
                    {!areSettingsVisible && (
                        <Button size="small" variant="outlined" tone="danger" onClick={openSettings}>
                            Open settings
                        </Button>
                    )}
                </Banner>
            )}
            {requestFailures.length > 0 && (
                <Popover.Root>
                    <Banner
                        category={StatusCategory.RETRYABLE_ERROR}
                        text={`${requestFailures.length} request ${requestFailures.length === 1 ? "failure" : "failures"}`}
                        onHide={hideBanners}
                        showDetails
                    >
                        {requestFailures.some((entry) => entry.canRetry) && (
                            <Button size="small" variant="outlined" tone="danger" onClick={retryAll}>
                                Retry all
                            </Button>
                        )}
                    </Banner>
                    <Popover.Popup align="start">
                        <Popover.Title fontSize="sm">Module status</Popover.Title>
                        <StatusOverview statusManager={statusManager} entries={details} />
                    </Popover.Popup>
                </Popover.Root>
            )}
            {transientDataStatuses.length > 0 && (
                <Banner
                    category={
                        transientDataStatuses.some((entry) => entry.category === StatusCategory.DATA_ERROR)
                            ? StatusCategory.DATA_ERROR
                            : StatusCategory.WARNING
                    }
                    text={transientSummary}
                    onHide={hideBanners}
                    elementRef={warningBannerRef}
                    countdownRef={countdownRef}
                />
            )}
        </div>
    );
}

type BannerProps = {
    category: StatusCategory;
    text: string;
    onHide: () => void;
    showDetails?: boolean;
    children?: React.ReactNode;
    elementRef?: React.RefObject<HTMLDivElement>;
    countdownRef?: React.RefObject<HTMLDivElement>;
};

function Banner(props: BannerProps): React.ReactNode {
    const isWarning = props.category === StatusCategory.WARNING;
    const summary = (
        <>
            <StatusCategoryIcon category={props.category} />
            <span className="min-w-0 truncate" title={props.text}>
                {props.text}
            </span>
        </>
    );

    return (
        <div
            ref={props.elementRef}
            className={resolveClassNames(
                "px-xs gap-x-xs py-4xs text-body-lg shadow-elevation-raised relative flex shrink-0 items-center justify-between border-b backdrop-blur-xs",
                {
                    "bg-warning/40 border-b-warning-subtle": isWarning,
                    "bg-danger/40 border-b-danger-subtle": !isWarning,
                },
            )}
        >
            {props.showDetails ? (
                <Popover.Trigger
                    variant="ghost"
                    tone="neutral"
                    size="small"
                    layoutClassName="min-w-0 flex-1 justify-start"
                    aria-label={`${props.text}; show status details`}
                >
                    {summary}
                </Popover.Trigger>
            ) : (
                <Typography as="span" size="xs" layoutClassName="gap-x-2xs flex min-w-0 flex-1 items-center">
                    {summary}
                </Typography>
            )}
            <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                {props.children}
                <Tooltip content="Restore banners in Global settings in the top bar.">
                    <Button size="small" variant="ghost" tone="neutral" onClick={props.onHide}>
                        <Typography as="span" size="xs">
                            Hide all banners
                        </Typography>
                    </Button>
                </Tooltip>
            </div>
            {props.countdownRef && (
                <div
                    ref={props.countdownRef}
                    aria-hidden="true"
                    className={resolveClassNames("absolute inset-x-0 bottom-0 h-[2px] origin-left", {
                        "bg-warning-strong": isWarning,
                        "bg-danger-strong": !isWarning,
                    })}
                />
            )}
        </div>
    );
}

function makeNewDataStatusSummary(entries: readonly StatusEntry[], statusManager: ModuleInstanceStatusManager): string {
    return makeStatusItems(entries)
        .map(function summarizeStatusItem(item) {
            if (item.stack && item.entries.length > 1) {
                const summary = statusManager.summarizeStack(item.entries.map((entry) => entry.id));
                return `${item.stack.title} (${item.entries.length})${summary ? `: ${summary}` : ""}`;
            }
            return item.entries[0].message;
        })
        .join(" · ");
}

function makeBannerFlight(
    source: HTMLElement | null,
    target: HTMLElement | null,
): { animation: Animation; cleanup: () => void } | null {
    if (!source || !target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return null;
    }

    const layer = target.closest<HTMLElement>("[data-warning-status-layer]");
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

    const clone = source.cloneNode(true) as HTMLElement;
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    Object.assign(clone.style, {
        position: "absolute",
        top: `${sourceRect.top - layerRect.top}px`,
        left: `${sourceRect.left - layerRect.left}px`,
        width: `${sourceRect.width}px`,
        height: `${sourceRect.height}px`,
        margin: "0",
        zIndex: "calc(var(--z-overlay) + 1)",
        pointerEvents: "none",
        overflow: "hidden",
        transformOrigin: "top left",
        willChange: "height, opacity, transform, width",
    });
    layer.append(clone);

    const highlightClasses = ["relative", "z-toast", "rounded-sm", "motion-safe:animate-pulse"];
    const addedHighlightClasses = highlightClasses.filter((className) => !button.classList.contains(className));
    button.classList.add(...highlightClasses);

    const deltaX = targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2);
    const deltaY = targetRect.top + targetRect.height / 2 - (sourceRect.top + sourceRect.height / 2);
    const controlX = deltaX * 0.5;
    const controlY = deltaY * 0.5 - Math.max(96, sourceRect.height * 2.5);
    const keyframes: Keyframe[] = Array.from({ length: 9 }, function makeArcKeyframe(_, index) {
        const progress = index / 8;
        const inverseProgress = 1 - progress;
        const centerX = 2 * inverseProgress * progress * controlX + progress ** 2 * deltaX;
        const centerY = 2 * inverseProgress * progress * controlY + progress ** 2 * deltaY;
        const widthProgress = progress ** 0.65;
        const heightProgress = progress ** 1.7;
        const width = sourceRect.width + (targetRect.width - sourceRect.width) * widthProgress;
        const height = sourceRect.height + (targetRect.height - sourceRect.height) * heightProgress;
        const translateX = centerX + (sourceRect.width - width) / 2;
        const translateY = centerY + (sourceRect.height - height) / 2;

        return {
            transform: `translate3d(${translateX}px, ${translateY}px, 0)`,
            width: `${width}px`,
            height: `${height}px`,
            opacity: Math.max(0, 1 - (progress - 0.8) / 0.2),
            borderRadius: `${widthProgress * 50}%`,
            offset: progress,
        };
    });
    const animation = clone.animate(keyframes, {
        duration: 850,
        easing: "ease-in-out",
        fill: "forwards",
    });
    const iconAnimation = target.animate(
        [
            { transform: "scale(1)", offset: 0 },
            { transform: "scale(1)", offset: 0.65 },
            { transform: "scale(1.12)", offset: 0.88 },
            { transform: "scale(1)", offset: 1 },
        ],
        { duration: 850, easing: "cubic-bezier(0.35, 0, 0.65, 1)" },
    );
    function cleanup() {
        clone.remove();
        iconAnimation.cancel();
        for (const className of addedHighlightClasses) {
            button.classList.remove(className);
        }
    }
    return { animation, cleanup };
}
