import React from "react";

import { ExpandLess, ExpandMore } from "@mui/icons-material";

import type { ModuleInstanceStatusManager, StatusEntry } from "@framework/internal/ModuleInstanceStatusManager";
import { makeStatusItems } from "@framework/internal/statusEntryUtils";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import { Button } from "@lib/components/Button";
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
                className="menu__item menu__label gap-2xs top-0 flex flex-wrap items-center justify-between"
            >
                <Typography as="h3" size="sm" weight="bolder">{`${props.title} (${props.entries.length})`}</Typography>
                {props.onRetryAll && props.entries.some((entry) => entry.canRetry) && (
                    <Button size="small" variant="outlined" tone="danger" onClick={props.onRetryAll}>
                        Retry all
                    </Button>
                )}
            </div>
            <ul className="gap-y-2xs [&>li:nth-child(even)]:bg-neutral/20 flex flex-col">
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
                className={resolveClassNames("bg-floating z-elevated gap-x-xs py-2xs sticky flex items-center", {
                    "shadow-elevation-raised": isExpanded,
                })}
            >
                <StatusCategoryIcon category={StatusCategory.WARNING} />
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
                        <Button
                            size="small"
                            variant="ghost"
                            tone="accent"
                            onClick={handleToggleExpanded}
                            aria-expanded={isExpanded}
                            aria-controls={stackContentId}
                        >
                            {isExpanded ? <ExpandLess /> : <ExpandMore />}
                            {isExpanded ? "Hide details" : `Show details`}
                        </Button>
                    </div>
                    {props.summary && (
                        <Typography
                            as="p"
                            size="xs"
                            tone="neutral"
                            layoutClassName="mt-3xs min-w-0 [overflow-wrap:anywhere]"
                        >
                            {props.summary}
                        </Typography>
                    )}
                </div>
            </div>
            {isExpanded && (
                <ul id={stackContentId} className="ml-2xs gap-y-2xs border-l-neutral flex flex-col border-l">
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
        <li className="gap-2xs ml-2xs flex flex-wrap items-center">
            {!props.isChild && <StatusCategoryIcon category={props.entry.category} />}
            {props.isChild && <span className="bg-neutral-strong -ml-2xs h-px w-2 shrink-0" />}
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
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
                <Button size="small" variant="outlined" tone="danger" onClick={handleRetry}>
                    Retry
                </Button>
            )}
        </li>
    );
}
