import React from "react";

import { Close, Replay, Settings, Tune } from "@mui/icons-material";

import {
    ModuleInstanceStatusManagerTopic,
    type PrivateModuleInstanceStatusManager,
    type StatusEntry,
} from "@framework/internal/PrivateModuleInstanceStatusManager";
import {
    makeActionRequiredText,
    makeDisplayedStatusEntries,
    makeStatusItems,
    makeUnavailableDashboardSettingsText,
} from "@framework/internal/statusEntryUtils";
import { ModuleInstanceTopic, useModuleInstanceTopicValue, type ModuleInstance } from "@framework/ModuleInstance";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import type { Workbench } from "@framework/Workbench";
import { Button } from "@lib/components/Button";
import { Tooltip } from "@lib/components/Tooltip";
import { Typography } from "@lib/components/Typography";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";
import { useModuleSettingsNavigation } from "./useModuleSettingsNavigation";
import {
    useTransientStatusBanner,
    type BannerPauseReason,
    type TransientStatusBanner,
} from "./useTransientStatusBanner";

type StatusBannersProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    statusIconRef: React.RefObject<HTMLSpanElement>;
    isVisible: boolean;
};

const DATA_STATUS_BANNER_MIN_TIMEOUT_MS = 5000;
// Longer, since the banner offers an action
const REQUEST_FAILURE_BANNER_MIN_TIMEOUT_MS = 10000;

export function StatusBanners(props: StatusBannersProps): React.ReactNode {
    const { areSettingsVisible, areDashboardSettingsVisible, openSettings, openDashboardSettings } =
        useModuleSettingsNavigation(props.workbench, props.moduleInstance.getId());
    const statusManager = props.moduleInstance.getStatusManager();
    const statusEntries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);
    const isLoading = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.LOADING);
    const entries = React.useMemo(
        () => makeDisplayedStatusEntries(statusEntries, isLoading),
        [statusEntries, isLoading],
    );
    const actionRequired = entries.filter((entry) => entry.category === StatusCategory.ACTION_REQUIRED);
    const unavailableDashboardSettings = entries.filter(
        (entry) => entry.category === StatusCategory.DASHBOARD_SETTING_UNAVAILABLE,
    );
    const requestFailures = React.useMemo(
        () => entries.filter((entry) => entry.category === StatusCategory.RETRYABLE_ERROR),
        [entries],
    );
    const dataErrors = React.useMemo(
        () => entries.filter((entry) => entry.category === StatusCategory.DATA_ERROR),
        [entries],
    );
    const warnings = React.useMemo(
        () => entries.filter((entry) => entry.category === StatusCategory.WARNING),
        [entries],
    );

    const requestFailureBanner = useTransientStatusBanner({
        activeEntries: requestFailures,
        isLoading,
        isVisible: props.isVisible,
        minTimeoutMs: REQUEST_FAILURE_BANNER_MIN_TIMEOUT_MS,
        makeText: makeRequestFailureText,
        flightTargetRef: props.statusIconRef,
    });
    function makeDataStatusText(dataStatuses: readonly StatusEntry[]) {
        return makeNewDataStatusSummary(dataStatuses, statusManager);
    }

    const dataErrorBanner = useTransientStatusBanner({
        activeEntries: dataErrors,
        isLoading,
        isVisible: props.isVisible,
        minTimeoutMs: DATA_STATUS_BANNER_MIN_TIMEOUT_MS,
        makeText: makeDataStatusText,
        flightTargetRef: props.statusIconRef,
    });
    const warningBanner = useTransientStatusBanner({
        activeEntries: warnings,
        isLoading,
        isVisible: props.isVisible,
        minTimeoutMs: DATA_STATUS_BANNER_MIN_TIMEOUT_MS,
        makeText: makeDataStatusText,
        flightTargetRef: props.statusIconRef,
    });

    const moduleTitle = useModuleInstanceTopicValue(props.moduleInstance, ModuleInstanceTopic.TITLE);
    const announcements = useStatusAnnouncements(moduleTitle, [
        {
            key: "requestFailures",
            entries: requestFailureBanner.entries,
            makeText: makeRequestFailureText,
            isUrgent: true,
        },
        {
            key: "dataErrors",
            entries: dataErrorBanner.entries,
            makeText: makeDataStatusText,
            isUrgent: false,
        },
        {
            key: "warnings",
            entries: warningBanner.entries,
            makeText: makeDataStatusText,
            isUrgent: false,
        },
        {
            key: "dashboardSettings",
            entries: props.isVisible ? unavailableDashboardSettings : [],
            makeText: makeUnavailableDashboardSettingsText,
            isUrgent: false,
        },
    ]);

    const hasVisibleBanners =
        actionRequired.length > 0 ||
        requestFailureBanner.entries.length > 0 ||
        dataErrorBanner.entries.length > 0 ||
        warningBanner.entries.length > 0 ||
        unavailableDashboardSettings.length > 0;

    const containerRef = React.useRef<HTMLDivElement>(null);
    const { resumeCountdown: resumeRequestFailureCountdown } = requestFailureBanner;
    const { resumeCountdown: resumeDataErrorCountdown } = dataErrorBanner;
    const { resumeCountdown: resumeWarningCountdown } = warningBanner;
    React.useEffect(function releasePausesLeftWithoutEvent() {
        // Removing the hovered or focused element, e.g. by closing a banner, doesn't reliably fire pointer leave or blur
        if (!hasVisibleBanners) {
            resumeRequestFailureCountdown("hover");
            resumeDataErrorCountdown("hover");
            resumeWarningCountdown("hover");
        }
        if (!containerRef.current?.contains(document.activeElement)) {
            resumeRequestFailureCountdown("focus");
            resumeDataErrorCountdown("focus");
            resumeWarningCountdown("focus");
        }
    });

    if (!hasVisibleBanners) {
        // The live regions stay mounted, so screen readers announce changes to them
        return <StatusLiveRegions announcements={announcements} />;
    }

    function retryAll() {
        statusManager.retryAll();
    }

    const retryableFailures = requestFailureBanner.entries.filter((entry) => entry.canRetry);

    function retrySingleFailure() {
        statusManager.retry(retryableFailures[0].id);
    }

    // Hovering or focusing any banner pauses all countdowns, so no banner disappears while the user is reading or
    // acting. Hover and focus are independent pause reasons: leaving with the pointer doesn't resume a focused banner.
    function pauseCountdowns(reason: BannerPauseReason) {
        requestFailureBanner.pauseCountdown(reason);
        dataErrorBanner.pauseCountdown(reason);
        warningBanner.pauseCountdown(reason);
    }

    function resumeCountdowns(reason: BannerPauseReason) {
        requestFailureBanner.resumeCountdown(reason);
        dataErrorBanner.resumeCountdown(reason);
        warningBanner.resumeCountdown(reason);
    }

    function handlePointerEnter() {
        pauseCountdowns("hover");
    }

    function handlePointerLeave() {
        resumeCountdowns("hover");
    }

    function handleFocus() {
        pauseCountdowns("focus");
    }

    function handleBlur(event: React.FocusEvent<HTMLDivElement>) {
        // Moving focus between the banners' controls keeps the countdowns paused
        if (event.currentTarget.contains(event.relatedTarget)) {
            return;
        }
        resumeCountdowns("focus");
    }

    return (
        <>
            <StatusLiveRegions announcements={announcements} />
            <div
                ref={containerRef}
                className="z-overlay absolute top-0 max-h-full w-full overflow-y-auto select-none"
                onPointerEnter={handlePointerEnter}
                onPointerLeave={handlePointerLeave}
                onFocus={handleFocus}
                onBlur={handleBlur}
            >
                {actionRequired.length > 0 && (
                    <Banner
                        category={StatusCategory.ACTION_REQUIRED}
                        text={makeActionRequiredText(actionRequired.length)}
                    >
                        {!areSettingsVisible && (
                            <Button size="small" variant="outlined" tone="danger" onClick={openSettings}>
                                <Settings /> Settings
                            </Button>
                        )}
                    </Banner>
                )}
                {unavailableDashboardSettings.length > 0 && (
                    <Banner
                        category={StatusCategory.DASHBOARD_SETTING_UNAVAILABLE}
                        text={makeUnavailableDashboardSettingsText(unavailableDashboardSettings)}
                        details={makeStatusDetailsText(unavailableDashboardSettings, statusManager)}
                    >
                        {!areDashboardSettingsVisible && (
                            <Button size="small" variant="outlined" tone="accent" onClick={openDashboardSettings}>
                                <Tune /> Settings
                            </Button>
                        )}
                    </Banner>
                )}
                {requestFailureBanner.entries.length > 0 && (
                    <Banner
                        category={StatusCategory.RETRYABLE_ERROR}
                        text={makeRequestFailureText(requestFailureBanner.entries)}
                        details={makeStatusDetailsText(requestFailureBanner.entries, statusManager)}
                        transientBanner={requestFailureBanner}
                    >
                        {retryableFailures.length === 1 && (
                            <Button size="small" variant="outlined" tone="neutral" onClick={retrySingleFailure}>
                                <Replay /> Retry
                            </Button>
                        )}
                        {retryableFailures.length > 1 && (
                            <Button size="small" variant="outlined" tone="neutral" onClick={retryAll}>
                                <Replay /> Retry all
                            </Button>
                        )}
                    </Banner>
                )}
                {dataErrorBanner.entries.length > 0 && (
                    <Banner
                        category={StatusCategory.DATA_ERROR}
                        text={makeNewDataStatusSummary(dataErrorBanner.entries, statusManager)}
                        details={makeStatusDetailsText(dataErrorBanner.entries, statusManager)}
                        transientBanner={dataErrorBanner}
                    />
                )}
                {warningBanner.entries.length > 0 && (
                    <Banner
                        category={StatusCategory.WARNING}
                        text={makeNewDataStatusSummary(warningBanner.entries, statusManager)}
                        details={makeStatusDetailsText(warningBanner.entries, statusManager)}
                        transientBanner={warningBanner}
                    />
                )}
            </div>
        </>
    );
}

type AnnouncementSource = {
    /** Identifies the banner */
    key: string;
    entries: readonly StatusEntry[];
    makeText: (entries: readonly StatusEntry[]) => string;
    /** Interrupts the screen reader instead of waiting until it is idle */
    isUrgent: boolean;
};

type Announcement = { id: number; text: string };

type StatusAnnouncements = { polite: Announcement | null; urgent: Announcement | null };

/**
 * Announces banners to screen readers when they show statuses they didn't show before, prefixed with the module
 * title. The fading banners disappear after a few seconds, so this goes through live regions that stay mounted.
 */
function useStatusAnnouncements(moduleTitle: string, sources: readonly AnnouncementSource[]): StatusAnnouncements {
    const [announcements, setAnnouncements] = React.useState<StatusAnnouncements>({ polite: null, urgent: null });
    const announcedIdentitiesRef = React.useRef(new Map<string, ReadonlySet<string>>());
    const nextIdRef = React.useRef(0);

    // `sources` is new on every render. Comparing identities keeps a status from being announced twice
    React.useEffect(
        function announceNewStatuses() {
            const politeTexts: string[] = [];
            const urgentTexts: string[] = [];
            for (const source of sources) {
                const announcedIdentities = announcedIdentitiesRef.current.get(source.key) ?? new Set();
                const hasNewEntries = source.entries.some((entry) => !announcedIdentities.has(entry.identity));
                announcedIdentitiesRef.current.set(source.key, new Set(source.entries.map((entry) => entry.identity)));
                if (hasNewEntries) {
                    (source.isUrgent ? urgentTexts : politeTexts).push(source.makeText(source.entries));
                }
            }
            if (politeTexts.length === 0 && urgentTexts.length === 0) {
                return;
            }

            const politeAnnouncement =
                politeTexts.length > 0
                    ? { id: nextIdRef.current++, text: `${moduleTitle}: ${politeTexts.join(". ")}` }
                    : null;
            const urgentAnnouncement =
                urgentTexts.length > 0
                    ? { id: nextIdRef.current++, text: `${moduleTitle}: ${urgentTexts.join(". ")}` }
                    : null;
            // Responds to banners showing new statuses, which are external state
            // eslint-disable-next-line @eslint-react/set-state-in-effect
            setAnnouncements(function addAnnouncements(previous) {
                return {
                    polite: politeAnnouncement ?? previous.polite,
                    urgent: urgentAnnouncement ?? previous.urgent,
                };
            });
        },
        [moduleTitle, sources],
    );

    return announcements;
}

type StatusLiveRegionsProps = {
    announcements: StatusAnnouncements;
};

// Each announcement gets a new element (keyed by id), so repeating the same text is announced again
function StatusLiveRegions(props: StatusLiveRegionsProps): React.ReactNode {
    const { polite, urgent } = props.announcements;

    return (
        <>
            <div role="status" aria-live="polite" className="sr-only">
                {polite && <span key={polite.id}>{polite.text}</span>}
            </div>
            <div role="alert" aria-live="assertive" className="sr-only">
                {urgent && <span key={urgent.id}>{urgent.text}</span>}
            </div>
        </>
    );
}

type BannerProps = {
    category: StatusCategory;
    text: string;
    /** Read-only overview of the banner's statuses, shown in a tooltip when hovering the text */
    details?: string;
    /** Makes the banner hide itself after a countdown, and adds a close button */
    transientBanner?: TransientStatusBanner;
    children?: React.ReactNode;
};

function Banner(props: BannerProps): React.ReactNode {
    const isWarning = props.category === StatusCategory.WARNING;
    const isInfo = props.category === StatusCategory.DASHBOARD_SETTING_UNAVAILABLE;

    const content = (
        <Typography
            as="span"
            size="xs"
            layoutClassName={resolveClassNames("gap-x-2xs flex min-w-0 flex-1 items-center", {
                "cursor-help": props.details !== undefined,
            })}
        >
            {/* Marked for the flight, which shows the icon and a placeholder for the text */}
            <span data-banner-flight-icon className="flex shrink-0">
                <StatusCategoryIcon category={props.category} />
            </span>
            <span data-banner-flight-text className="min-w-0 truncate">
                {props.text}
            </span>
        </Typography>
    );
    return (
        <div
            ref={props.transientBanner?.bannerRef}
            className={resolveClassNames(
                "px-xs gap-x-xs py-4xs text-body-lg shadow-elevation-raised relative flex shrink-0 items-center justify-between border-b backdrop-blur-xs",
                {
                    "bg-warning/40 border-b-warning-subtle": isWarning,
                    "bg-info/40 border-b-info-subtle": isInfo,
                    "bg-danger/40 border-b-danger-subtle": !isWarning && !isInfo,
                },
            )}
        >
            {props.details !== undefined ? (
                <Tooltip content={props.details} side="bottom" align="start">
                    {content}
                </Tooltip>
            ) : (
                content
            )}
            <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                {props.children}
                {props.transientBanner && (
                    <Button
                        size="small"
                        variant="ghost"
                        tone="neutral"
                        iconOnly
                        aria-label="Close"
                        title="Close"
                        onClick={props.transientBanner.dismiss}
                    >
                        <Close fontSize="inherit" />
                    </Button>
                )}
            </div>
            {props.transientBanner && (
                <div
                    ref={props.transientBanner.countdownRef}
                    aria-hidden="true"
                    className={resolveClassNames(
                        "absolute inset-x-0 bottom-0 h-[2px] origin-left [transform:scaleX(0)]",
                        {
                            "bg-warning-strong": isWarning,
                            "bg-danger-strong": !isWarning,
                        },
                    )}
                />
            )}
        </div>
    );
}

// Short causes of retryable request failures, by HTTP status code (as reported in `additionalInfo.statusCode`)
const REQUEST_FAILURE_CAUSES: Partial<Record<number, string>> = {
    408: "Request timed out",
    429: "Too many requests",
    502: "Service unavailable",
    503: "Service unavailable",
    504: "Request timed out",
};

/**
 * A single failure shows its message. Several show their count, followed by their causes - each once, with its
 * count, e.g. "3 request failures: Service unavailable (2), Request timed out".
 * Failures without a known status code, e.g. network errors, use their message as cause.
 */
function makeRequestFailureText(entries: readonly StatusEntry[]): string {
    if (entries.length === 1) {
        return entries[0].message;
    }

    const countsPerCause = new Map<string, number>();
    for (const entry of entries) {
        const cause = getRequestFailureCause(entry);
        countsPerCause.set(cause, (countsPerCause.get(cause) ?? 0) + 1);
    }
    const causes = Array.from(countsPerCause.entries()).map(function makeCauseWithCount([cause, count]) {
        return count > 1 ? `${cause} (${count})` : cause;
    });

    return `${entries.length} request failures: ${causes.join(", ")}`;
}

function getRequestFailureCause(entry: StatusEntry): string {
    const statusCode = entry.additionalInfo?.statusCode;
    return (typeof statusCode === "number" ? REQUEST_FAILURE_CAUSES[statusCode] : undefined) ?? entry.message;
}

function makeNewDataStatusSummary(
    entries: readonly StatusEntry[],
    statusManager: PrivateModuleInstanceStatusManager,
): string {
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

/**
 * One line per status (stacks summarized), followed by its additional info, e.g. status code and endpoint.
 */
function makeStatusDetailsText(
    entries: readonly StatusEntry[],
    statusManager: PrivateModuleInstanceStatusManager,
): string {
    return makeStatusItems(entries)
        .map(function makeStatusItemDetails(item) {
            if (item.stack && item.entries.length > 1) {
                const summary = statusManager.summarizeStack(item.entries.map((entry) => entry.id));
                return `• ${item.stack.title} (${item.entries.length})${summary ? `: ${summary}` : ""}`;
            }

            const entry = item.entries[0];
            if (!entry.additionalInfo) {
                return `• ${entry.message}`;
            }
            const additionalInfo = Object.entries(entry.additionalInfo)
                .map(([key, value]) => `${key}: ${value}`)
                .join(" · ");
            return `• ${entry.message}\n   ${additionalInfo}`;
        })
        .join("\n");
}
