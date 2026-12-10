import React from "react";

import { ExpandLess, ExpandMore, Replay } from "@mui/icons-material";

import type {
    PrivateModuleInstanceStatusManager,
    StatusEntry,
} from "@framework/internal/PrivateModuleInstanceStatusManager";
import { makeStatusItems } from "@framework/internal/statusEntryUtils";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { Button } from "@lib/components/Button";
import { Tooltip } from "@lib/components/Tooltip";
import { Typography } from "@lib/components/Typography";
import { useElementSize } from "@lib/hooks/useElementSize";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";

type StatusOverviewProps = {
    statusManager: PrivateModuleInstanceStatusManager;
    entries: readonly StatusEntry[];
};

export function StatusOverview(props: StatusOverviewProps): React.ReactNode {
    const { statusManager } = props;
    const requestFailures = props.entries.filter((entry) => entry.category === StatusCategory.RETRYABLE_ERROR);
    const dataErrors = props.entries.filter((entry) => entry.category === StatusCategory.DATA_ERROR);
    const warnings = props.entries.filter((entry) => entry.category === StatusCategory.WARNING);
    const unavailableDashboardSettings = props.entries.filter(
        (entry) => entry.category === StatusCategory.DASHBOARD_SETTING_UNAVAILABLE,
    );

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
            {unavailableDashboardSettings.length > 0 && (
                <>
                    {(requestFailures.length > 0 || dataErrors.length > 0 || warnings.length > 0) && (
                        <div role="separator" className="menu__separator" />
                    )}
                    <StatusSection
                        title="Unavailable dashboard settings"
                        entries={unavailableDashboardSettings}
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
                className={resolveClassNames(
                    "bg-floating z-elevated gap-x-2xs px-3xs py-2xs sticky grid grid-cols-[auto_minmax(0,1fr)_auto] items-center",
                )}
            >
                <StatusCategoryIcon category={StatusCategory.WARNING} />
                <Typography
                    as="div"
                    size="xs"
                    weight="bolder"
                    layoutClassName="min-w-0 truncate"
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
                    {isExpanded ? "less" : `more`}
                </Button>
                {props.summary && (
                    <Typography as="p" size="xs" tone="neutral" layoutClassName="col-[2/-1] mt-3xs wrap-anywhere">
                        {props.summary}
                    </Typography>
                )}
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

    const canRetry = props.entry.category === StatusCategory.RETRYABLE_ERROR && props.entry.canRetry;

    // The icon and the button are centred on the message; the details go underneath, indented to the message
    return (
        <li
            className={resolveClassNames("gap-x-2xs p-3xs grid items-center", {
                "grid-cols-[auto_minmax(0,1fr)_auto]": canRetry,
                "grid-cols-[auto_minmax(0,1fr)]": !canRetry,
            })}
        >
            {!props.isChild && <StatusCategoryIcon category={props.entry.category} />}
            {props.isChild && <span className="bg-neutral-strong -ml-3xs h-px w-2" />}
            <Typography as="span" size="xs" layoutClassName="wrap-anywhere">
                {props.entry.message}
            </Typography>
            {canRetry && (
                <Tooltip content="Retry">
                    <Button
                        size="small"
                        variant="ghost"
                        tone="accent"
                        aria-label={`Retry: ${props.entry.message}`}
                        onClick={handleRetry}
                    >
                        <Replay />
                    </Button>
                </Tooltip>
            )}
            {props.entry.additionalInfo && (
                <Typography as="div" size="xs" tone="neutral" layoutClassName="col-[2/-1] wrap-anywhere">
                    {Object.entries(props.entry.additionalInfo)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(" · ")}
                </Typography>
            )}
        </li>
    );
}
