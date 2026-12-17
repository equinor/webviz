import React from "react";

import { BugReport, ClearAll, Error, History, Info, Warning } from "@mui/icons-material";

import { GuiState, useGuiValue } from "@framework/GuiMessageBroker";
import { Drawer } from "@framework/internal/components/Drawer";
import { DashboardTopic } from "@framework/internal/Dashboard";
import type { LogEntry } from "@framework/internal/PrivateModuleInstanceLog";
import { ModuleInstanceLogTopic } from "@framework/internal/PrivateModuleInstanceLog";
import type { ModuleInstance } from "@framework/ModuleInstance";
import { LogSeverity } from "@framework/ModuleInstanceLog";
import type { Workbench } from "@framework/Workbench";
import { Button } from "@lib/components/Button";
import { Tooltip } from "@lib/components/Tooltip";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { createPortal } from "@lib/utils/createPortal";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";
import { convertRemToPixels } from "@lib/utils/screenUnitConversions";

import { useActiveDashboard } from "../../ActiveDashboardBoundary";

export type ModuleInstanceLogProps = {
    workbench: Workbench;
    onClose: () => void;
};

export const ModuleInstanceLog = React.memo(function ModuleInstanceLog(props: ModuleInstanceLogProps) {
    const dashboard = useActiveDashboard();
    const [details, setDetails] = React.useState<Record<string, unknown> | null>(null);
    const [detailsPosY, setDetailsPosY] = React.useState<number>(0);
    const [pointerOverDetails, setPointerOverDetails] = React.useState<boolean>(false);

    const activeModuleInstanceId = usePublishSubscribeTopicValue(dashboard, DashboardTopic.ACTIVE_MODULE_INSTANCE_ID);
    const moduleInstance = activeModuleInstanceId ? dashboard.getModuleInstance(activeModuleInstanceId) : null;
    const showDebugEntries = useGuiValue(props.workbench.getGuiMessageBroker(), GuiState.DevToolsVisible);

    const ref = React.useRef<HTMLDivElement>(null);
    const boundingClientRect = useElementBoundingRect(ref);
    const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    React.useEffect(function handleMount() {
        const currentTimeoutRef = timeoutRef.current;
        return function handleUnmount() {
            if (currentTimeoutRef) {
                clearTimeout(currentTimeoutRef);
            }
        };
    }, []);

    function handleClose() {
        props.onClose();
    }

    function handleClearAll() {
        if (moduleInstance) {
            moduleInstance.getLog().clear();
        }
    }

    function makeTitle() {
        if (!moduleInstance) {
            return "Module log";
        }

        return `Log for ${moduleInstance.getModule().getName()}`;
    }

    function makeActions() {
        if (!moduleInstance) {
            return null;
        }

        return (
            <Tooltip content="Clear all messages">
                <Button onClick={handleClearAll} tone="danger" variant="ghost" iconOnly size="small">
                    <ClearAll fontSize="inherit" />
                </Button>
            </Tooltip>
        );
    }

    const handleShowDetails = React.useCallback(function handleShowDetails(
        details: Record<string, unknown>,
        posY: number,
    ) {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        setDetails(details);
        setDetailsPosY(posY);
    }, []);

    const handleHideDetails = React.useCallback(
        function handleHideDetails() {
            if (pointerOverDetails) {
                return;
            }
            setDetails(null);
        },
        [pointerOverDetails],
    );

    const handleDetailsPointerEnter = React.useCallback(function handleDetailsPointerEnter() {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        setPointerOverDetails(true);
    }, []);

    const handleDetailsPointerLeave = React.useCallback(function handleDetailsPointerLeave() {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
            setPointerOverDetails(false);
            setDetails(null);
        }, 500);
    }, []);

    let right = 0;
    if (boundingClientRect) {
        right = window.innerWidth - boundingClientRect.left + 10;
    }

    return (
        <div ref={ref} className="h-full w-full">
            <Drawer title={makeTitle()} icon={<History />} visible={true} onClose={handleClose} actions={makeActions()}>
                <div className="px-xs py-xs gap-y-4xs text-body-sm flex h-full flex-col overflow-y-auto">
                    {moduleInstance ? (
                        <LogList
                            moduleInstance={moduleInstance}
                            showDebugEntries={showDebugEntries}
                            onShowDetails={handleShowDetails}
                            onHideDetails={handleHideDetails}
                        />
                    ) : (
                        <div className="text-neutral-subtle flex h-full w-full flex-col items-center justify-center">
                            No module selected
                        </div>
                    )}
                </div>
            </Drawer>
            {details &&
                createPortal(
                    <DetailsPopup
                        details={details}
                        right={right}
                        top={detailsPosY}
                        onPointerEnter={handleDetailsPointerEnter}
                        onPointerLeave={handleDetailsPointerLeave}
                    />,
                )}
        </div>
    );
});

type LogListProps = {
    onShowDetails: (details: Record<string, unknown>, yPos: number) => void;
    onHideDetails: () => void;
    moduleInstance: ModuleInstance<any, any>;
    showDebugEntries: boolean;
};

function LogList(props: LogListProps): React.ReactNode {
    const entries = usePublishSubscribeTopicValue(props.moduleInstance.getLog(), ModuleInstanceLogTopic.ENTRIES);

    // Newest first
    const log = entries.filter((entry) => props.showDebugEntries || entry.severity !== LogSeverity.DEBUG).reverse();

    if (log.length === 0) {
        return (
            <div className="text-neutral-subtle flex h-full w-full flex-col items-center justify-center">
                No log entries
            </div>
        );
    }

    return (
        <>
            {log.map((entry, index) => {
                const prevDateTime = log[index - 1]?.timestampMs ?? 0;
                let showDatetime = false;

                if (new Date(entry.timestampMs).getMinutes() !== new Date(prevDateTime).getMinutes()) {
                    showDatetime = true;
                }

                return (
                    <React.Fragment key={entry.id}>
                        {showDatetime && (
                            <div className="border-b-neutral px-xs py-4xs text-neutral-subtle text-body-xs sticky border-b text-right">
                                {convertDatetimeMsToHumanReadableString(entry.timestampMs)}
                            </div>
                        )}
                        <LogEntryComponent
                            logEntry={entry}
                            onShowDetails={props.onShowDetails}
                            onHideDetails={props.onHideDetails}
                        />
                    </React.Fragment>
                );
            })}
        </>
    );
}

type LogEntryProps = {
    logEntry: LogEntry;
    onShowDetails: (details: Record<string, unknown>, yPos: number) => void;
    onHideDetails: () => void;
};

function LogEntryComponent(props: LogEntryProps): React.ReactNode {
    const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    React.useEffect(function handleMount() {
        const currentTimeoutRef = timeoutRef.current;
        return function handleUnmount() {
            if (currentTimeoutRef) {
                clearTimeout(currentTimeoutRef);
            }
        };
    }, []);

    React.useEffect(
        function handleOnHideFunctionChange() {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
        },
        [props.onHideDetails],
    );

    function handleShowDetails(e: React.MouseEvent<HTMLDivElement>) {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        const details = props.logEntry.details;
        if (!details) {
            return;
        }
        const target = e.currentTarget;
        timeoutRef.current = setTimeout(() => {
            props.onShowDetails(details, target.getBoundingClientRect().top);
        }, 500);
    }

    function handleHideDetails() {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
            props.onHideDetails();
        }, 500);
    }

    return (
        <div
            className={resolveClassNames("py-3xs px-2xs group/log-item gap-x-2xs hover:bg-accent flex items-center", {
                "cursor-help": Boolean(props.logEntry.details),
            })}
            onMouseEnter={handleShowDetails}
            onMouseLeave={handleHideDetails}
        >
            <LogSeverityIcon severity={props.logEntry.severity} />
            <span title={props.logEntry.message} className="grow">
                {props.logEntry.message}
            </span>
            <span className="text-body-xs group-hover/log-item:text-neutral-subtle text-transparent">
                {convertDatetimeMsToHumanReadableString(props.logEntry.timestampMs, true)}
            </span>
        </div>
    );
}

function LogSeverityIcon(props: { severity: LogSeverity }): React.ReactNode {
    switch (props.severity) {
        case LogSeverity.DEBUG:
            return <BugReport fontSize="inherit" className="text-neutral-subtle" />;
        case LogSeverity.INFO:
            return <Info fontSize="inherit" className="text-info-subtle" />;
        case LogSeverity.WARNING:
            return <Warning fontSize="inherit" className="text-warning-subtle" />;
        case LogSeverity.ERROR:
            return <Error fontSize="inherit" className="text-danger-subtle" />;
    }
}

type DetailsPopupProps = {
    details: Record<string, unknown>;
    right: number;
    top: number;
    onPointerEnter: () => void;
    onPointerLeave: () => void;
};

function DetailsPopup(props: DetailsPopupProps): React.ReactNode {
    const style: React.CSSProperties = { right: props.right };
    if (props.top > window.innerHeight / 2) {
        style.bottom = window.innerHeight - props.top - convertRemToPixels(3);
    } else {
        style.top = props.top;
    }

    return (
        <div
            className="border-neutral-subtle bg-surface z-overlay p-xs text-body-sm absolute w-96 border shadow-lg"
            style={style}
            onPointerEnter={props.onPointerEnter}
            onPointerLeave={props.onPointerLeave}
        >
            <table className="w-full border-separate border-spacing-2">
                <tbody>
                    {Object.entries(props.details).map(([key, value]) => (
                        <tr key={key}>
                            <td className="text-neutral-subtle font-bold">{key}</td>
                            <td>{String(value)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function convertDatetimeMsToHumanReadableString(datetimeMs: number, showSeconds?: boolean): string {
    const dateNow = new Date();
    const dateThen = new Date(datetimeMs);

    const weekDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const weekDay = weekDays[dateThen.getDay()];
    const day = pad(dateThen.getDate(), 2);
    const month = pad(dateThen.getMonth() + 1, 2);
    const year = dateThen.getFullYear();
    const hours = pad(dateThen.getHours(), 2);
    const minutes = pad(dateThen.getMinutes(), 2);
    const seconds = pad(dateThen.getSeconds(), 2);

    if (
        dateNow.getFullYear() === dateThen.getFullYear() &&
        dateNow.getMonth() === dateThen.getMonth() &&
        dateNow.getDate() === dateThen.getDate()
    ) {
        if (!showSeconds) {
            return `${hours}:${minutes}`;
        }

        return `${hours}:${minutes}:${seconds}`;
    }

    if (
        dateNow.getFullYear() === dateThen.getFullYear() &&
        dateNow.getMonth() === dateThen.getMonth() &&
        dateNow.getDate() - dateThen.getDate() === 1
    ) {
        if (!showSeconds) {
            return `Yesterday ${hours}:${minutes}`;
        }

        return `Yesterday ${hours}:${minutes}:${seconds}`;
    }

    if (dateNow.getTime() - dateThen.getTime() < 7 * 24 * 60 * 60 * 1000) {
        if (!showSeconds) {
            return `${weekDay} ${hours}:${minutes}`;
        }

        return `${weekDay} ${hours}:${minutes}:${seconds}`;
    }

    if (!showSeconds) {
        return `${day}.${month}.${year} ${hours}:${minutes}`;
    }

    return `${day}.${month}.${year} ${hours}:${minutes}:${seconds}`;
}

function pad(num: number, size: number): string {
    let s = num + "";
    while (s.length < size) {
        s = "0" + s;
    }
    return s;
}
