import React from "react";

import type { PopoverRootActions } from "@base-ui/react";
import {
    Block,
    Close,
    CloseFullscreen,
    Error,
    History,
    Input,
    Link,
    MoreVert,
    OpenInFull,
    Output,
    Warning,
} from "@mui/icons-material";

import { GuiEvent, GuiState, RightDrawerContent, useGuiValue, useSetGuiState } from "@framework/GuiMessageBroker";
import { useDashboard } from "@framework/internal/components/DashboardContext";
import {
    SETTINGS_PANEL_DEFAULT_VISIBLE_WIDTH_PERCENT,
    SETTINGS_PANEL_MIN_VISIBLE_WIDTH_PERCENT,
} from "@framework/internal/components/SettingsContentPanels";
import { ChannelManagerNotificationTopic } from "@framework/internal/DataChannels/ChannelManager";
import { ModuleInstanceStatusManagerTopic } from "@framework/internal/ModuleInstanceStatusManager";
import {
    countStatusEntries,
    makeActionRequiredText,
    makeDisplayedStatusEntries,
} from "@framework/internal/statusEntryUtils";
import { PrivateWorkbenchSessionTopic } from "@framework/internal/WorkbenchSession/PrivateWorkbenchSession";
import type { ModuleInstance } from "@framework/ModuleInstance";
import { ModuleInstanceTopic, useModuleInstanceTopicValue } from "@framework/ModuleInstance";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import { SyncSettingsMeta } from "@framework/SyncSettings";
import type { Workbench } from "@framework/Workbench";
import { Badge } from "@lib/components/Badge";
import { Button } from "@lib/components/Button";
import { CircularProgress } from "@lib/components/CircularProgress";
import { LinearProgress } from "@lib/components/LinearProgress";
import { Menu } from "@lib/components/Menu";
import { Popover } from "@lib/components/Popover";
import { Separator } from "@lib/components/Separator";
import { Tooltip } from "@lib/components/Tooltip";
import { Typography } from "@lib/components/Typography";
import { useElementSize } from "@lib/hooks/useElementSize";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { StatusCategoryIcon } from "./statusCategoryIcon";

export type HeaderProps = {
    workbench: Workbench;
    isMaximized?: boolean;
    isMinimized?: boolean;
    moduleInstance: ModuleInstance<any, any>;
    isDragged: boolean;
    onPointerDown?: (event: React.PointerEvent<HTMLDivElement>) => void;
};

const COMPACT_WIDTH_THRESHOLD_PX = 320;

export const Header: React.FC<HeaderProps> = (props) => {
    const { dashboard } = useDashboard();
    const isSnapshot = usePublishSubscribeTopicValue(
        props.workbench.getSessionManager().getActiveSession(),
        PrivateWorkbenchSessionTopic.IS_SNAPSHOT,
    );
    const moduleInstanceId = props.moduleInstance.getId();
    const guiMessageBroker = props.workbench.getGuiMessageBroker();

    const statusManager = props.moduleInstance.getStatusManager();
    const statusEntries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);
    const isLoading = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.LOADING);

    const persistedSettingsInvalid = useModuleInstanceTopicValue(
        props.moduleInstance,
        ModuleInstanceTopic.HAS_INVALID_PERSISTED_SETTINGS,
    );
    const persistedViewInvalid = useModuleInstanceTopicValue(
        props.moduleInstance,
        ModuleInstanceTopic.HAS_INVALID_PERSISTED_VIEW,
    );

    const invalidPersistedState = persistedSettingsInvalid || persistedViewInvalid;

    const channelManager = props.moduleInstance.getChannelManager();
    const receivers = usePublishSubscribeTopicValue(channelManager, ChannelManagerNotificationTopic.RECEIVERS_CHANGE);

    const editConnections = React.useCallback(
        function editConnections() {
            guiMessageBroker.setState(GuiState.EditDataChannelConnections, true);
            guiMessageBroker.publishEvent(GuiEvent.EditDataChannelConnectionsForModuleInstanceRequest, {
                moduleInstanceId,
            });
        },
        [guiMessageBroker, moduleInstanceId],
    );

    const headerRef = React.useRef<HTMLDivElement>(null);
    const { width: headerWidth } = useElementSize(headerRef);
    const isCompact = headerWidth < COMPACT_WIDTH_THRESHOLD_PX;

    const maximize = React.useCallback(
        function maximize() {
            const currentLayout = dashboard.getLayout();
            dashboard.setLayout(
                currentLayout.map((l) => ({ ...l, maximized: l.moduleInstanceId === moduleInstanceId })),
            );
            dashboard.setActiveModuleInstanceId(moduleInstanceId);
        },
        [moduleInstanceId, dashboard],
    );

    const restore = React.useCallback(
        function restore() {
            dashboard.setLayout(dashboard.getLayout().map((l) => ({ ...l, maximized: false })));
        },
        [dashboard],
    );

    const handleRemoveClick = React.useCallback(
        function handleRemoveClick(e: React.PointerEvent<HTMLButtonElement>) {
            if (isSnapshot) {
                return;
            }
            guiMessageBroker.publishEvent(GuiEvent.RemoveModuleInstanceRequest, { moduleInstanceId: moduleInstanceId });

            e.preventDefault();
            e.stopPropagation();
        },
        [isSnapshot, guiMessageBroker, moduleInstanceId],
    );

    function handleDoubleClick(e: React.PointerEvent<HTMLDivElement>) {
        e.preventDefault();
        e.stopPropagation();
    }

    function handlePointerUp(e: React.PointerEvent<HTMLButtonElement>) {
        e.stopPropagation();
    }

    const displayedStatusEntries = makeDisplayedStatusEntries(statusEntries, isLoading);
    const { numErrors, numWarnings, numActionRequired } = countStatusEntries(displayedStatusEntries);
    const hasErrors = numErrors > 0;
    // Acknowledging a warning hides its banner, but the shown data is still affected by it
    const hasWarnings = displayedStatusEntries.some((entry) => entry.category === StatusCategory.WARNING);

    const sharedActionProps: HeaderActionsProps = {
        workbench: props.workbench,
        moduleInstance: props.moduleInstance,
        isMaximized: props.isMaximized,
        isMinimized: props.isMinimized,
        isSnapshotMode: isSnapshot,
        onMaximize: maximize,
        onRestore: restore,
    };

    const compactActionProps: CompactHeaderActionsProps = {
        ...sharedActionProps,
        isLoading,
        numErrors,
        numWarnings,
        numActionRequired,
        hasDataReceiver: receivers.length > 0,
        onEditConnections: editConnections,
    };

    return (
        <div
            ref={headerRef}
            className={resolveClassNames(
                "px-xs gap-4xs bg-neutral shadow-elevation-raised py-4xs text-body-lg border-neutral-subtle relative flex touch-none items-center border select-none",
                {
                    "bg-danger!": hasErrors || invalidPersistedState,
                    "bg-warning!": !hasErrors && !invalidPersistedState && hasWarnings,
                    "bg-neutral-subtle!": !hasErrors && !invalidPersistedState && !hasWarnings && props.isMinimized,
                },
            )}
            onDoubleClick={handleDoubleClick}
        >
            <ModuleLoadingBar moduleInstance={props.moduleInstance} />

            <ModuleTitle
                workbench={props.workbench}
                moduleInstance={props.moduleInstance}
                isDragged={props.isDragged}
                isSnapshotMode={isSnapshot}
                onPointerDown={props.onPointerDown}
            />

            {!isCompact ? (
                <DefaultHeaderActions {...sharedActionProps} />
            ) : (
                <CompactHeaderActions {...compactActionProps} />
            )}

            <div className="gap-4xs flex shrink-0 items-center">
                <Separator orientation="vertical" />
                <Tooltip content={isSnapshot ? "Cannot remove modules in snapshot mode" : "Remove this module"}>
                    {/* Using a span to ensure the tooltip has a child with enabled pointer-events */}
                    <span>
                        <Button
                            onPointerDown={handleRemoveClick}
                            onPointerUp={handlePointerUp}
                            disabled={isSnapshot}
                            tone="danger"
                            variant="ghost"
                            size="small"
                            iconOnly
                        >
                            <Close fontSize="inherit" />
                        </Button>
                    </span>
                </Tooltip>
            </div>
        </div>
    );
};

type HeaderActionsProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    isMaximized?: boolean;
    isMinimized?: boolean;
    isSnapshotMode?: boolean;
    onMaximize: () => void;
    onRestore: () => void;
};

function DefaultHeaderActions(props: HeaderActionsProps): React.ReactNode {
    function handlePointerUp(e: React.PointerEvent<HTMLButtonElement>) {
        e.stopPropagation();
    }

    function handleMaximizePointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        props.onMaximize();
        e.preventDefault();
        e.stopPropagation();
    }

    function handleRestorePointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        props.onRestore();
        e.preventDefault();
        e.stopPropagation();
    }

    return (
        <>
            <SyncedSettingsIndicator moduleInstance={props.moduleInstance} />
            <Separator orientation="vertical" />
            <StatusIndicator
                workbench={props.workbench}
                moduleInstance={props.moduleInstance}
                isMinimized={props.isMinimized}
            />
            <Separator orientation="vertical" />
            <DataChannelButtons
                workbench={props.workbench}
                moduleInstance={props.moduleInstance}
                isMinimized={props.isMinimized}
                isMaximized={props.isMaximized}
                isSnapshotMode={props.isSnapshotMode}
            />
            <Separator orientation="vertical" />
            {props.isMaximized ? (
                <Tooltip content="Restore">
                    <Button
                        onPointerDown={handleRestorePointerDown}
                        onPointerUp={handlePointerUp}
                        variant="ghost"
                        tone="neutral"
                        size="small"
                        iconOnly
                    >
                        <CloseFullscreen fontSize="inherit" />
                    </Button>
                </Tooltip>
            ) : (
                <Tooltip content="Maximize">
                    <Button
                        onPointerDown={handleMaximizePointerDown}
                        onPointerUp={handlePointerUp}
                        variant="ghost"
                        tone="neutral"
                        size="small"
                        iconOnly
                    >
                        <OpenInFull fontSize="inherit" />
                    </Button>
                </Tooltip>
            )}
        </>
    );
}

type MenuBadgeProps = {
    numErrors: number;
    numWarnings: number;
    numActionRequired: number;
    numSyncedSettings: number;
    children: React.ReactNode;
};

function MenuBadge(props: MenuBadgeProps): React.ReactNode {
    const hasErrors = props.numErrors > 0;
    const hasActionRequired = props.numActionRequired > 0;
    const hasWarnings = props.numWarnings > 0;
    const hasSyncedSettings = props.numSyncedSettings > 0;

    if (hasErrors || hasActionRequired) {
        return (
            <Badge badgeContent={props.numErrors + props.numActionRequired} tone="danger">
                {props.children}
            </Badge>
        );
    }

    if (hasWarnings) {
        return (
            <Badge badgeContent={props.numWarnings} tone="warning">
                {props.children}
            </Badge>
        );
    }

    if (hasSyncedSettings) {
        return (
            <Badge badgeContent={props.numSyncedSettings} tone="info">
                {props.children}
            </Badge>
        );
    }

    return props.children;
}

function makeStatusIcon(numErrors: number, numWarnings: number, numActionRequired: number): React.ReactNode {
    if (numActionRequired > 0) {
        return (
            <span className="relative flex size-[1em] items-center justify-center">
                <Block fontSize="inherit" color="error" />
            </span>
        );
    }

    if (numErrors > 0) {
        return (
            <span className="relative flex size-[1em] items-center justify-center">
                <Error fontSize="inherit" color="error" />
                {numWarnings > 0 && (
                    <Warning
                        fontSize="inherit"
                        color="warning"
                        className="absolute -right-1 -bottom-1 text-[0.65em]!"
                    />
                )}
            </span>
        );
    }

    return (
        <span className="relative flex size-[1em] items-center justify-center">
            <Warning fontSize="inherit" color="warning" />
        </span>
    );
}

function makeStatusText(numErrors: number, numWarnings: number, numActionRequired: number): string {
    const parts: string[] = [];

    if (numActionRequired > 0) {
        parts.push(`${numActionRequired} action${numActionRequired > 1 ? "s" : ""} required`);
    }
    if (numErrors > 0) {
        parts.push(`${numErrors} error${numErrors > 1 ? "s" : ""}`);
    }
    if (numWarnings > 0) {
        parts.push(`${numWarnings} warning${numWarnings > 1 ? "s" : ""}`);
    }

    return parts.join(", ");
}

type CompactHeaderActionsProps = HeaderActionsProps & {
    isLoading: boolean;
    numErrors: number;
    numWarnings: number;
    numActionRequired: number;
    hasDataReceiver: boolean;
    onEditConnections: () => void;
};

function CompactHeaderActions(props: CompactHeaderActionsProps): React.ReactNode {
    const syncedSettings = useModuleInstanceTopicValue(props.moduleInstance, ModuleInstanceTopic.SYNCED_SETTINGS);
    const showModuleLog = useShowModuleLog(props.workbench, props.moduleInstance.getId());

    return (
        <div className="gap-4xs flex shrink-0 items-center">
            <DataChannelButtons
                workbench={props.workbench}
                moduleInstance={props.moduleInstance}
                isMinimized={false}
                isMaximized={props.isMaximized}
                isSnapshotMode={props.isSnapshotMode}
                showChannelsOnly
            />
            <Separator orientation="vertical" />
            <Menu.Root>
                <Menu.Trigger>
                    <Button variant="ghost" size="small" tone="neutral" iconOnly title="More options">
                        <MenuBadge
                            numErrors={props.numErrors}
                            numWarnings={props.numWarnings}
                            numActionRequired={props.numActionRequired}
                            numSyncedSettings={syncedSettings.length}
                        >
                            <MoreVert fontSize="inherit" />
                        </MenuBadge>
                    </Button>
                </Menu.Trigger>
                <Menu.Popup>
                    {syncedSettings.length > 0 && (
                        <Menu.SubmenuItem
                            triggerIcon={
                                <Badge badgeContent={syncedSettings.length} corner="top-left" tone="info">
                                    <Link fontSize="inherit" />
                                </Badge>
                            }
                            triggerContent="Synced settings"
                        >
                            {syncedSettings.map((setting) => (
                                <Menu.Item
                                    key={setting}
                                    icon={<Link fontSize="inherit" />}
                                    text={`Syncs "${SyncSettingsMeta[setting].name}" across the dashboard`}
                                />
                            ))}
                        </Menu.SubmenuItem>
                    )}
                    {(props.numErrors > 0 || props.numWarnings > 0 || props.numActionRequired > 0) && (
                        <Menu.Item
                            icon={makeStatusIcon(props.numErrors, props.numWarnings, props.numActionRequired)}
                            text={makeStatusText(props.numErrors, props.numWarnings, props.numActionRequired)}
                        />
                    )}
                    <Menu.Item icon={<History fontSize="inherit" />} text="Show module log" onClick={showModuleLog} />
                    {props.hasDataReceiver && !props.isSnapshotMode && (
                        <Menu.Item
                            icon={<Input fontSize="inherit" />}
                            text="Edit data connections"
                            onClick={props.onEditConnections}
                        />
                    )}
                    <Menu.Separator />
                    {props.isMaximized ? (
                        <Menu.Item
                            icon={<CloseFullscreen fontSize="inherit" />}
                            text="Restore"
                            onClick={props.onRestore}
                        />
                    ) : (
                        <Menu.Item
                            icon={<OpenInFull fontSize="inherit" />}
                            text="Maximize"
                            onClick={props.onMaximize}
                        />
                    )}
                </Menu.Popup>
            </Menu.Root>
        </div>
    );
}

type ModuleLoadingBarProps = {
    moduleInstance: ModuleInstance<any, any>;
};

function ModuleLoadingBar(props: ModuleLoadingBarProps) {
    const isLoading = usePublishSubscribeTopicValue(
        props.moduleInstance.getStatusManager(),
        ModuleInstanceStatusManagerTopic.LOADING,
    );

    return (
        <div
            className={resolveClassNames("absolute -bottom-0.5 left-0 w-full", {
                hidden: !isLoading,
            })}
        >
            <LinearProgress variant="indeterminate" size="small" />
        </div>
    );
}

type ModuleTitleProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    isDragged: boolean;
    isSnapshotMode?: boolean;
    onPointerDown?: (event: React.PointerEvent<HTMLDivElement>) => void;
};

function ModuleTitle(props: ModuleTitleProps) {
    const title = useModuleInstanceTopicValue(props.moduleInstance, ModuleInstanceTopic.TITLE);
    const devToolsVisible = useGuiValue(props.workbench.getGuiMessageBroker(), GuiState.DevToolsVisible);

    function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
        if (props.isSnapshotMode) return;

        props.onPointerDown?.(e);
    }

    return (
        <div
            className={resolveClassNames("py-3xs text-body-sm font-bolder gap-x-sm flex min-w-0 grow items-center", {
                "cursor-grabbing": props.isDragged,
                "cursor-move": !props.isDragged && !props.isSnapshotMode,
            })}
            onPointerDown={handlePointerDown}
        >
            <span
                className="min-w-0 grow overflow-hidden text-ellipsis whitespace-nowrap"
                title={title}
                data-module-title={props.moduleInstance.getModule().getDefaultTitle()}
            >
                {title}
            </span>
            {devToolsVisible && (
                <span
                    title={props.moduleInstance.getId()}
                    className="text-body-xs min-w-0 overflow-hidden font-light text-ellipsis whitespace-nowrap"
                >
                    {props.moduleInstance.getId()}
                </span>
            )}
        </div>
    );
}

type SyncedSettingsIndicatorProps = {
    moduleInstance: ModuleInstance<any, any>;
};

function SyncedSettingsIndicator(props: SyncedSettingsIndicatorProps) {
    const syncedSettings = useModuleInstanceTopicValue(props.moduleInstance, ModuleInstanceTopic.SYNCED_SETTINGS);

    return (
        <div className="gap-x-2xs flex items-center">
            {syncedSettings.map((setting) => (
                <Tooltip
                    content={`This module syncs its "${SyncSettingsMeta[setting].name}" setting in the current dashboard.`}
                    key={setting}
                >
                    <span className="bg-info-strong px-3xs py-3xs text-body-xs text-info-strong-on-emphasis font-bolder flex cursor-help items-center justify-center rounded-sm leading-none">
                        {SyncSettingsMeta[setting].abbreviation}
                    </span>
                </Tooltip>
            ))}
        </div>
    );
}

type DataChannelButtonsProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    isMinimized?: boolean;
    isMaximized?: boolean;
    isSnapshotMode?: boolean;
    showChannelsOnly?: boolean;
};

function DataChannelButtons(props: DataChannelButtonsProps): React.ReactNode {
    const dataChannelOriginRef = React.useRef<HTMLButtonElement>(null);

    const guiMessageBroker = props.workbench.getGuiMessageBroker();
    const channelManager = props.moduleInstance.getChannelManager();

    const channels = usePublishSubscribeTopicValue(channelManager, ChannelManagerNotificationTopic.CHANNELS_CHANGE);
    const receivers = usePublishSubscribeTopicValue(channelManager, ChannelManagerNotificationTopic.RECEIVERS_CHANGE);

    // We can cheaply count connection numbers each render, so we subscribe to the revision number here just to trigger re-renders
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _connectionStateRevision = usePublishSubscribeTopicValue(
        channelManager,
        ChannelManagerNotificationTopic.CONNECTION_STATE_REVISION,
    );

    const numIncomingConnections = channelManager.getNumberOfIncomingConnections();
    const numOutgoingConnections = channelManager.getNumberOfOutgoingConnections();

    const hasDataChannel = channels.length > 0;
    const hasDataReceiver = receivers.length > 0;
    const showDataChannelButtons = !props.isMinimized && !props.isMaximized && (hasDataChannel || hasDataReceiver);

    function handleDataChannelOriginPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        if (!dataChannelOriginRef.current) return;

        if (props.isSnapshotMode) {
            return;
        }

        guiMessageBroker.publishEvent(GuiEvent.DataChannelOriginPointerDown, {
            moduleInstanceId: props.moduleInstance.getId(),
            originElement: dataChannelOriginRef.current,
        });

        e.preventDefault();
        e.stopPropagation();
    }

    function handleReceiversPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
        e.stopPropagation();

        guiMessageBroker.setState(GuiState.EditDataChannelConnections, true);
        guiMessageBroker.publishEvent(GuiEvent.EditDataChannelConnectionsForModuleInstanceRequest, {
            moduleInstanceId: props.moduleInstance.getId(),
        });
    }

    function handleReceiverPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        e.stopPropagation();
    }

    if (!showDataChannelButtons) return null;

    function makeChannelOutButtonTitle(): string {
        const msg = props.isSnapshotMode
            ? "Cannot change data channels in snapshot mode"
            : "Drag to connect data channels to other modules";

        return appendConnectionCount(msg, numOutgoingConnections);
    }

    function makeChannelInButtonTitle(): string {
        const message = props.isSnapshotMode ? "Show input data channels" : "Edit input data channels";

        return appendConnectionCount(message, numIncomingConnections);
    }

    function appendConnectionCount(title: string, connectionCount: number): string {
        if (connectionCount === 0) return title;

        return `${title} (${connectionCount} active ${connectionCount === 1 ? "connection" : "connections"})`;
    }

    return (
        <>
            {hasDataChannel && (
                <Button
                    id={`moduleinstance-${props.moduleInstance.getId()}-data-channel-origin`}
                    ref={dataChannelOriginRef}
                    layoutClassName="cursor-grab! touch-none"
                    title={makeChannelOutButtonTitle()}
                    disabled={props.isSnapshotMode}
                    onPointerDown={handleDataChannelOriginPointerDown}
                    iconOnly
                    variant="ghost"
                    size="small"
                    tone="neutral"
                >
                    <Badge badgeContent={numOutgoingConnections} invisible={props.isMinimized}>
                        <Output fontSize="inherit" />
                    </Badge>
                </Button>
            )}
            {hasDataReceiver && !props.showChannelsOnly && (
                <Button
                    title={makeChannelInButtonTitle()}
                    onPointerDown={handleReceiverPointerDown}
                    onPointerUp={handleReceiversPointerUp}
                    iconOnly
                    variant="ghost"
                    size="small"
                    tone="neutral"
                >
                    <Badge badgeContent={numIncomingConnections} invisible={props.isMinimized}>
                        <Input fontSize="inherit" />
                    </Badge>
                </Button>
            )}
        </>
    );
}

type StatusIndicatorProps = {
    workbench: Workbench;
    moduleInstance: ModuleInstance<any, any>;
    isMinimized?: boolean;
};

function StatusIndicator(props: StatusIndicatorProps): React.ReactNode {
    const popoverActionsRef = React.useRef<PopoverRootActions | null>(null);
    const showModuleLog = useShowModuleLog(props.workbench, props.moduleInstance.getId());

    const statusManager = props.moduleInstance.getStatusManager();
    const statusEntries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);
    const isLoading = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.LOADING);

    const displayedEntries = makeDisplayedStatusEntries(statusEntries, isLoading);
    const { numErrors, numWarnings, numActionRequired } = countStatusEntries(displayedEntries);
    const numUnacknowledged = numErrors + numWarnings + numActionRequired;

    const hasActionRequired = displayedEntries.some((entry) => entry.category === StatusCategory.ACTION_REQUIRED);
    const hasWarnings = displayedEntries.some((entry) => entry.category === StatusCategory.WARNING);
    const hasErrors = displayedEntries.some(
        (entry) => entry.category === StatusCategory.DATA_ERROR || entry.category === StatusCategory.RETRYABLE_ERROR,
    );

    const stateIndicators: React.ReactNode[] = [];

    if (isLoading) {
        stateIndicators.push(
            <Tooltip key="header-loading" content="This module is currently loading new content.">
                <div className="px-3xs flex cursor-help items-center justify-center">
                    <CircularProgress size={16} />
                </div>
            </Tooltip>,
        );
    }

    if (displayedEntries.length > 0) {
        const badgeTitle =
            numUnacknowledged > 0
                ? makeStatusText(numErrors, numWarnings, numActionRequired)
                : "All statuses acknowledged";

        stateIndicators.push(
            <Popover.Root key="state-indicator-warning" actionsRef={popoverActionsRef}>
                <Popover.Trigger variant="ghost" size="small" iconOnly tone="neutral" aria-label={badgeTitle}>
                    <Tooltip content={badgeTitle} side="bottom">
                        <Badge badgeContent={numUnacknowledged} invisible={props.isMinimized}>
                            <div className="gap-x-4xs flex items-center whitespace-nowrap">
                                <Block
                                    fontSize="inherit"
                                    color="error"
                                    style={{ display: hasActionRequired ? "block" : "none" }}
                                />
                                <Error
                                    fontSize="inherit"
                                    color="error"
                                    style={{ display: hasErrors ? "block" : "none" }}
                                    className={resolveClassNames({
                                        "-ml-xs": hasActionRequired,
                                    })}
                                />
                                <div className="overflow-hidden">
                                    <Warning
                                        fontSize="inherit"
                                        color="warning"
                                        style={{ display: hasWarnings ? "block" : "none" }}
                                        className={resolveClassNames({
                                            "-ml-xs": hasErrors || hasActionRequired,
                                        })}
                                    />
                                </div>
                            </div>
                        </Badge>
                    </Tooltip>
                </Popover.Trigger>
                <Popover.Popup side="bottom">
                    <Popover.Content>
                        <ul className="gap-y-2xs p-2xs flex flex-col">
                            {numActionRequired > 0 && (
                                <li className="px-3xs py-4xs flex flex-col">
                                    <Typography
                                        as="span"
                                        size="xs"
                                        tone="neutral"
                                        layoutClassName="gap-x-2xs flex items-center"
                                    >
                                        <StatusCategoryIcon category={StatusCategory.ACTION_REQUIRED} />
                                        {makeActionRequiredText(numActionRequired)}
                                    </Typography>
                                </li>
                            )}
                            {displayedEntries
                                .filter((entry) => entry.category !== StatusCategory.ACTION_REQUIRED)
                                .map((entry) => (
                                    <li key={entry.id} className="px-3xs py-4xs flex flex-col">
                                        <Typography
                                            as="span"
                                            size="xs"
                                            title={entry.message}
                                            tone="neutral"
                                            layoutClassName="gap-x-2xs flex items-center"
                                        >
                                            <StatusCategoryIcon category={entry.category} />
                                            {entry.message}
                                            {entry.acknowledged && " (acknowledged)"}
                                        </Typography>
                                        {entry.additionalInfo && (
                                            <Typography as="span" size="xs" tone="neutral">
                                                {makeAdditionalInfoText(entry.additionalInfo)}
                                            </Typography>
                                        )}
                                    </li>
                                ))}
                        </ul>
                    </Popover.Content>
                </Popover.Popup>
            </Popover.Root>,
        );
    }

    stateIndicators.push(
        <Tooltip content="Show log for this module" key="header-module-log">
            <Button
                onClick={showModuleLog}
                variant="ghost"
                tone="neutral"
                size="small"
                iconOnly
                aria-label="Show log for this module"
            >
                <History fontSize="inherit" />
            </Button>
        </Tooltip>,
    );

    return <>{stateIndicators}</>;
}

function makeAdditionalInfoText(additionalInfo: Readonly<Record<string, string | number>>): string {
    return Object.entries(additionalInfo)
        .map(([key, value]) => `${key}: ${value}`)
        .join(" · ");
}

function useShowModuleLog(workbench: Workbench, moduleInstanceId: string): () => void {
    const { dashboard } = useDashboard();
    const guiMessageBroker = workbench.getGuiMessageBroker();
    const setRightSettingsPanelWidth = useSetGuiState(guiMessageBroker, GuiState.RightSettingsPanelWidthInPercent);
    const setRightDrawerContent = useSetGuiState(guiMessageBroker, GuiState.RightDrawerContent);

    return React.useCallback(
        function showModuleLog() {
            if (
                guiMessageBroker.getState(GuiState.RightSettingsPanelWidthInPercent) <=
                SETTINGS_PANEL_MIN_VISIBLE_WIDTH_PERCENT
            ) {
                setRightSettingsPanelWidth(SETTINGS_PANEL_DEFAULT_VISIBLE_WIDTH_PERCENT);
            }
            dashboard.setActiveModuleInstanceId(moduleInstanceId);
            setRightDrawerContent(RightDrawerContent.ModuleInstanceLog);
        },
        [guiMessageBroker, setRightSettingsPanelWidth, dashboard, moduleInstanceId, setRightDrawerContent],
    );
}
