import React from "react";

import { Close, ExpandLess, ExpandMore } from "@mui/icons-material";

import { GuiState, LeftSettingsPanelContent, useGuiValue, useSetGuiState } from "@framework/GuiMessageBroker";
import { useDashboard } from "@framework/internal/components/DashboardContext";
import { DashboardTopic } from "@framework/internal/Dashboard";
import type { StatusEntry } from "@framework/internal/ModuleInstanceStatusManager";
import { ModuleInstanceStatusManagerTopic } from "@framework/internal/ModuleInstanceStatusManager";
import {
    countStatusEntries,
    makeActionRequiredText,
    makeDisplayedStatusEntries,
} from "@framework/internal/statusEntryUtils";
import type { ModuleInstance } from "@framework/ModuleInstance";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import type { Workbench } from "@framework/Workbench";
import { Button } from "@lib/components/Button";
import { Typography } from "@lib/components/Typography";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";
import { Chip } from "@lib/components/Chip";

type StatusBannersProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
};

/**
 * Shows the module instance's statuses as banners over the top of its view, most severe first.
 */
export function StatusBanners(props: StatusBannersProps): React.ReactNode {
    const { dashboard } = useDashboard();
    const activeModuleInstanceId = usePublishSubscribeTopicValue(dashboard, DashboardTopic.ACTIVE_MODULE_INSTANCE_ID);
    const isLeftSettingsPanelCollapsed = useGuiValue(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelIsCollapsed,
    );
    const leftSettingsPanelContent = useGuiValue(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelContent,
    );
    const setLeftSettingsPanelContent = useSetGuiState(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelContent,
    );
    const setLeftSettingsPanelIsCollapsed = useSetGuiState(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelIsCollapsed,
    );

    const statusManager = props.moduleInstance.getStatusManager();
    const statusEntries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);
    const isLoading = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.LOADING);

    const bannerEntries = makeDisplayedStatusEntries(statusEntries, isLoading).filter(function isBannerShown(entry) {
        return !entry.acknowledged;
    });
    const { numActionRequired } = countStatusEntries(bannerEntries);
    const bannerItems = makeBannerItems(
        bannerEntries.filter((entry) => entry.category !== StatusCategory.ACTION_REQUIRED),
    );
    const areSettingsVisible =
        !isLeftSettingsPanelCollapsed &&
        leftSettingsPanelContent === LeftSettingsPanelContent.ModuleSettings &&
        activeModuleInstanceId === props.moduleInstance.getId();

    if (numActionRequired === 0 && bannerItems.length === 0) {
        return null;
    }

    function handleGoToSettings() {
        dashboard.setActiveModuleInstanceId(props.moduleInstance.getId());
        setLeftSettingsPanelContent(LeftSettingsPanelContent.ModuleSettings);
        setLeftSettingsPanelIsCollapsed(false);
    }

    function handleRetry(id: string) {
        statusManager.retry(id);
    }

    function handleAcknowledge(id: string) {
        statusManager.acknowledge(id);
    }

    function handleAcknowledgeAll(ids: string[]) {
        for (const id of ids) {
            statusManager.acknowledge(id);
        }
    }

    return (
        <div className="z-overlay absolute flex max-h-[40%] w-full flex-col overflow-y-auto select-none">
            {numActionRequired > 0 && (
                <div className={makeBannerClassName(false)}>
                    <div className="gap-x-2xs flex min-w-0 items-center">
                        <span className="flex shrink-0 items-center">
                            <StatusCategoryIcon category={StatusCategory.ACTION_REQUIRED} />
                        </span>
                        <Typography as="span" size="xs" layoutClassName="min-w-0 truncate">
                            {makeActionRequiredText(numActionRequired)}
                        </Typography>
                    </div>
                    <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                        {!areSettingsVisible && (
                            <Button size="small" variant="outlined" tone="danger" onClick={handleGoToSettings}>
                                Open settings
                            </Button>
                        )}
                    </div>
                </div>
            )}
            {bannerItems.map((item) =>
                item.entries.length > 1 && item.stack ? (
                    <StackedWarningBanner
                        key={`stack-${item.stack.key}`}
                        title={item.stack.title}
                        summary={statusManager.summarizeStack(item.entries.map((entry) => entry.id))}
                        entries={item.entries}
                        onAcknowledge={handleAcknowledge}
                        onAcknowledgeAll={handleAcknowledgeAll}
                    />
                ) : (
                    <StatusBanner
                        key={item.entries[0].id}
                        entry={item.entries[0]}
                        onRetry={handleRetry}
                        onAcknowledge={handleAcknowledge}
                    />
                ),
            )}
        </div>
    );
}

type BannerItem = {
    stack: StatusEntry["stack"];
    entries: StatusEntry[];
};

/**
 * Groups entries with the same stack key into one item, placed where the first of them is.
 */
function makeBannerItems(entries: readonly StatusEntry[]): BannerItem[] {
    const items: BannerItem[] = [];
    const stackItems = new Map<string, BannerItem>();

    for (const entry of entries) {
        if (!entry.stack) {
            items.push({ stack: null, entries: [entry] });
            continue;
        }

        const stackItem = stackItems.get(entry.stack.key);
        if (stackItem) {
            stackItem.entries.push(entry);
            continue;
        }

        const newStackItem: BannerItem = { stack: entry.stack, entries: [entry] };
        stackItems.set(entry.stack.key, newStackItem);
        items.push(newStackItem);
    }

    return items;
}

function makeBannerClassName(isWarning: boolean): string {
    return resolveClassNames(
        "px-xs gap-x-xs py-4xs text-body-lg shadow-elevation-raised flex shrink-0 items-center justify-between border-b backdrop-blur-xs",
        {
            "bg-warning/40 border-b-warning-subtle": isWarning,
            "bg-danger/40 border-b-danger-subtle": !isWarning,
        },
    );
}

type StackedWarningBannerProps = {
    title: string;
    /** Made by the stack's `summarize` from the shown entries, if it has one */
    summary: string | null;
    entries: StatusEntry[];
    onAcknowledge: (id: string) => void;
    onAcknowledgeAll: (ids: string[]) => void;
};

function StackedWarningBanner(props: StackedWarningBannerProps): React.ReactNode {
    const [isExpanded, setIsExpanded] = React.useState(false);
    const text = props.summary ?? `${props.title} (${props.entries.length})`;

    function handleToggleExpanded() {
        setIsExpanded((previous) => !previous);
    }

    function handleAcknowledgeAllClick() {
        props.onAcknowledgeAll(props.entries.map((entry) => entry.id));
    }

    return (
        <div className="my-4xs border-l-warning-strong flex shrink-0 flex-col border-l-4">
            <div className={makeBannerClassName(true)}>
                <div className="gap-x-2xs flex min-w-0 items-center">
                    <span className="flex shrink-0 items-center">
                        <StatusCategoryIcon category={StatusCategory.WARNING} />
                    </span>
                    <Typography as="span" size="xs" title={text} layoutClassName="min-w-0 truncate">
                        {text}
                    </Typography>
                </div>
                <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                    <Button
                        size="small"
                        variant="ghost"
                        tone="neutral"
                        aria-label={isExpanded ? "Hide details" : "Show details"}
                        title={isExpanded ? "Hide details" : "Show details"}
                        aria-expanded={isExpanded}
                        onClick={handleToggleExpanded}
                    >
                        <span className="bg-warning text-warning-subtle text-body-xs py-4xs px-2xs rounded">
                            {props.entries.length}
                        </span>
                        {isExpanded ? <ExpandLess /> : <ExpandMore />}
                    </Button>
                    <Button
                        size="small"
                        variant="ghost"
                        tone="neutral"
                        iconOnly
                        aria-label="Acknowledge all"
                        title="Acknowledge all and hide"
                        onClick={handleAcknowledgeAllClick}
                    >
                        <Close />
                    </Button>
                </div>
            </div>
            {isExpanded &&
                props.entries.map((entry) => (
                    <StackedWarningRow key={entry.id} entry={entry} onAcknowledge={props.onAcknowledge} />
                ))}
        </div>
    );
}

type StackedWarningRowProps = {
    entry: StatusEntry;
    onAcknowledge: (id: string) => void;
};

function StackedWarningRow(props: StackedWarningRowProps): React.ReactNode {
    function handleAcknowledgeClick() {
        props.onAcknowledge(props.entry.id);
    }

    return (
        <div className={resolveClassNames(makeBannerClassName(true), "pl-lg!")}>
            <Typography as="span" size="xs" title={props.entry.message} layoutClassName="min-w-0 truncate">
                {props.entry.message}
            </Typography>
            <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                <Button
                    size="small"
                    variant="ghost"
                    tone="neutral"
                    iconOnly
                    aria-label="Acknowledge"
                    title="Acknowledge and hide"
                    onClick={handleAcknowledgeClick}
                >
                    <Close />
                </Button>
            </div>
        </div>
    );
}

type StatusBannerProps = {
    entry: StatusEntry;
    onRetry: (id: string) => void;
    onAcknowledge: (id: string) => void;
};

function StatusBanner(props: StatusBannerProps): React.ReactNode {
    const isWarning = props.entry.category === StatusCategory.WARNING;

    function handleRetryClick() {
        props.onRetry(props.entry.id);
    }

    function handleAcknowledgeClick() {
        props.onAcknowledge(props.entry.id);
    }

    return (
        <div className={makeBannerClassName(isWarning)}>
            <div className="gap-x-2xs flex min-w-0 items-center">
                <span className="flex shrink-0 items-center">
                    <StatusCategoryIcon category={props.entry.category} />
                </span>
                <Typography as="span" size="xs" title={props.entry.message} layoutClassName="min-w-0 truncate">
                    {props.entry.message}
                </Typography>
            </div>
            {/* Fits a small button, so banners have the same height with and without actions */}
            <div className="gap-x-2xs flex min-h-6 shrink-0 items-center">
                {props.entry.category === StatusCategory.RETRYABLE_ERROR && (
                    <>
                        {props.entry.canRetry && (
                            <Button size="small" variant="outlined" tone="danger" onClick={handleRetryClick}>
                                Retry
                            </Button>
                        )}
                        <Button size="small" variant="ghost" tone="danger" onClick={handleAcknowledgeClick}>
                            Dismiss
                        </Button>
                    </>
                )}
                {isWarning && (
                    <Button
                        size="small"
                        variant="ghost"
                        tone="neutral"
                        iconOnly
                        aria-label="Acknowledge"
                        title="Acknowledge and hide"
                        onClick={handleAcknowledgeClick}
                    >
                        <Close />
                    </Button>
                )}
            </div>
        </div>
    );
}
