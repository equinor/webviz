import React from "react";

import { ExpandLess, ExpandMore, Replay } from "@mui/icons-material";

import type { ModuleInstanceStatusManager, StatusEntry } from "@framework/internal/ModuleInstanceStatusManager";
import { makeStatusItems } from "@framework/internal/statusEntryUtils";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import { Button } from "@lib/components/Button";
import { Tooltip } from "@lib/components/Tooltip";
import { Typography } from "@lib/components/Typography";
import { useElementSize } from "@lib/hooks/useElementSize";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";

type StatusOverviewProps = {
    statusManager: ModuleInstanceStatusManager;
    entries: readonly StatusEntry[];
};

export function StatusOverview(props: StatusOverviewProps): React.ReactNode {
    const { statusManager } = props;
    const requestFailures = props.entries.filter((entry) => entry.category === StatusCategory.RETRYABLE_ERROR);
    const dataErrors = props.entries.filter((entry) => entry.category === StatusCategory.DATA_ERROR);
    const warnings = props.entries.filter((entry) => entry.category === StatusCategory.WARNING);

    function handleRetry(id: string) {
        statusManager.retry(id);
    }

    function handleRetryAll() {
        statusManager.retryAll();
    }

    function summarizeStack(ids: string[]) {
        return statusManager.summarizeStack(ids);
    }

    return (
        <div className="max-h-[min(65vh,32rem)] w-[min(24rem,calc(100vw-4rem))] overflow-y-auto">
            {requestFailures.length > 0 && (
                <StatusSection
                    title="Request failures"
                    entries={requestFailures}
                    onRetry={handleRetry}
                    onRetryAll={handleRetryAll}
                    summarizeStack={summarizeStack}
                />
            )}
            {dataErrors.length > 0 && (
                <>
                    {requestFailures.length > 0 && <div role="separator" className="menu__separator" />}
                    <StatusSection
                        title="Data errors"
                        entries={dataErrors}
                        onRetry={handleRetry}
                        summarizeStack={summarizeStack}
                    />
                </>
            )}
            {warnings.length > 0 && (
                <>
                    {(requestFailures.length > 0 || dataErrors.length > 0) && (
                        <div role="separator" className="menu__separator" />
                    )}
                    <StatusSection
                        title="Warnings"
                        entries={warnings}
                        onRetry={handleRetry}
                        summarizeStack={summarizeStack}
                    />
                </>
            )}
        </div>
    );
}

type StatusSectionProps = {
    title: string;
    entries: StatusEntry[];
    onRetry: (id: string) => void;
    onRetryAll?: () => void;
    summarizeStack: (ids: string[]) => string | null;
};

function StatusSection(props: StatusSectionProps): React.ReactNode {
    const items = makeStatusItems(props.entries);
    const sectionTitleRef = React.useRef<HTMLDivElement>(null);
    const { height: sectionTitleHeight } = useElementSize(sectionTitleRef);

    return (
        <section className="py-2xs px-2xs">
            <div
                ref={sectionTitleRef}
                className="menu__item menu__label gap-2xs top-0 flex items-center justify-between pr-0!"
            >
                <Typography as="h3" size="sm" weight="bolder">{`${props.title} (${props.entries.length})`}</Typography>
                {props.onRetryAll && props.entries.filter((entry) => entry.canRetry).length > 1 && (
                    <Tooltip content="Retry all">
                        <Button
                            size="small"
                            variant="ghost"
                            tone="accent"
                            onClick={props.onRetryAll}
                            layoutClassName="shrink-0"
                        >
                            <Replay /> all
                        </Button>
                    </Tooltip>
                )}
            </div>
            <ul className="gap-y-4xs [&>li:nth-child(even)]:bg-neutral/20 flex flex-col">
                {items.map((item) =>
                    item.stack && item.entries.length > 1 ? (
                        <StackedStatus
                            key={item.stack.key}
                            title={item.stack.title}
                            summary={props.summarizeStack(item.entries.map((entry) => entry.id))}
                            entries={item.entries}
                            onRetry={props.onRetry}
                            sectionTitleHeight={sectionTitleHeight}
                        />
                    ) : (
                        <StatusRow key={item.entries[0].id} entry={item.entries[0]} onRetry={props.onRetry} />
                    ),
                )}
            </ul>
        </section>
    );
}

type StackedStatusProps = {
    title: string;
    summary: string | null;
    entries: StatusEntry[];
    onRetry: (id: string) => void;
    sectionTitleHeight: number;
};

function StackedStatus(props: StackedStatusProps): React.ReactNode {
    const [isExpanded, setIsExpanded] = React.useState(false);
    const stackContentId = React.useId();

    function handleToggleExpanded() {
        setIsExpanded((previous) => !previous);
    }

    return (
        <li>
            <div
                style={{ top: props.sectionTitleHeight }}
                className={resolveClassNames("bg-floating z-elevated gap-x-2xs px-3xs py-2xs sticky flex items-start")}
            >
                <FirstLineSlot>
                    <StatusCategoryIcon category={StatusCategory.WARNING} />
                </FirstLineSlot>
                <div className="static min-w-0 flex-1">
                    <div className="gap-x-2xs flex items-center justify-between">
                        <Typography
                            as="span"
                            size="xs"
                            weight="bolder"
                            layoutClassName="min-w-0 flex-1 truncate"
                            title={`${props.title} (${props.entries.length})`}
                        >
                            {`${props.title} (${props.entries.length})`}
                        </Typography>
                        <FirstLineSlot>
                            <Button
                                size="small"
                                variant="ghost"
                                tone="accent"
                                onClick={handleToggleExpanded}
                                aria-expanded={isExpanded}
                                aria-controls={stackContentId}
                            >
                                {isExpanded ? <ExpandLess /> : <ExpandMore />}
                                {isExpanded ? "less" : `more`}
                            </Button>
                        </FirstLineSlot>
                    </div>
                    {props.summary && (
                        <Typography as="p" size="xs" tone="neutral" layoutClassName="mt-3xs min-w-0 wrap-anywhere">
                            {props.summary}
                        </Typography>
                    )}
                </div>
            </div>
            {isExpanded && (
                <ul
                    id={stackContentId}
                    className="ml-2xs gap-y-4xs border-l-neutral bg-neutral/10 border-b-neutral-subtle pb-xs flex flex-col border-b border-l"
                >
                    {props.entries.map((entry) => (
                        <StatusRow key={entry.id} entry={entry} onRetry={props.onRetry} isChild />
                    ))}
                </ul>
            )}
        </li>
    );
}

type StatusRowProps = {
    entry: StatusEntry;
    isChild?: boolean;
    onRetry: (id: string) => void;
};

function StatusRow(props: StatusRowProps): React.ReactNode {
    function handleRetry() {
        props.onRetry(props.entry.id);
    }

    return (
        <li className="gap-2xs p-3xs flex items-start">
            <FirstLineSlot>
                {!props.isChild && <StatusCategoryIcon category={props.entry.category} />}
                {props.isChild && <span className="bg-neutral-strong -ml-3xs h-px w-2" />}
            </FirstLineSlot>
            <div className="min-w-0 flex-1 wrap-anywhere">
                <Typography as="span" size="xs">
                    {props.entry.message}
                </Typography>
                {props.entry.additionalInfo && (
                    <Typography as="div" size="xs" tone="neutral">
                        {Object.entries(props.entry.additionalInfo)
                            .map(([key, value]) => `${key}: ${value}`)
                            .join(" · ")}
                    </Typography>
                )}
            </div>
            {props.entry.category === StatusCategory.RETRYABLE_ERROR && props.entry.canRetry && (
                <FirstLineSlot>
                    <Tooltip content="Retry">
                        <Button size="small" variant="ghost" tone="accent" onClick={handleRetry}>
                            <Replay />
                        </Button>
                    </Tooltip>
                </FirstLineSlot>
            )}
        </li>
    );
}

type FirstLineSlotProps = {
    children: React.ReactNode;
};

// One xs text line high, so icons and buttons center on the first line of the adjacent text
function FirstLineSlot(props: FirstLineSlotProps): React.ReactNode {
    return <span className="text-body-xs leading-body-xs flex h-[1lh] shrink-0 items-center">{props.children}</span>;
}
