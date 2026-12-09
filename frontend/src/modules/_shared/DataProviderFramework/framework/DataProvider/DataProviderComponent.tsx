import type React from "react";

import { Block, CheckCircle, Difference, Error, ExpandLess, ExpandMore } from "@mui/icons-material";

import type { StatusMessage } from "@framework/ModuleInstanceStatusController";
import { Button } from "@lib/components/Button";
import { CircularProgress } from "@lib/components/CircularProgress";
import { Tooltip } from "@lib/components/Tooltip";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { SortableListItem } from "../../components/item";
import { ItemDelegateTopic } from "../../delegates/ItemDelegate";
import type { SettingManager } from "../SettingManager/SettingManager";
import { SettingManagerComponent } from "../SettingManager/SettingManagerComponent";
import { EditName } from "../utilityComponents/EditName";
import { ErrorBadge } from "../utilityComponents/ErrorBadge";
import { ErrorOverlay } from "../utilityComponents/ErrorOverlay";
import { RemoveItemButton } from "../utilityComponents/RemoveItemButton";
import { StatusMessages } from "../utilityComponents/StatusWriterMessages";
import { VisibilityToggle } from "../utilityComponents/VisibilityToggle";

import { DataProviderStatus, DataProviderTopic } from "./DataProvider";
import type { DataProvider } from "./DataProvider";

export type DataProviderComponentProps = {
    dataProvider: DataProvider<any, any>;
};

export function DataProviderComponent(props: DataProviderComponentProps): React.ReactNode {
    const isExpanded = usePublishSubscribeTopicValue(props.dataProvider.getItemDelegate(), ItemDelegateTopic.EXPANDED);
    const status = usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.STATUS);
    usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.REVISION_NUMBER);
    const isErrorOrInvalid = status === DataProviderStatus.ERROR || status === DataProviderStatus.INVALID_SETTINGS;

    function makeSetting(setting: SettingManager<any>) {
        const manager = props.dataProvider.getItemDelegate().getDataProviderManager();

        if (!manager) {
            return null;
        }
        return (
            <SettingManagerComponent key={setting.getId()} setting={setting} manager={manager} sharedSetting={false} />
        );
    }

    function makeSettings(settings: Record<string, SettingManager<any>>): React.ReactNode[] {
        const settingNodes: React.ReactNode[] = [];
        for (const key of Object.keys(settings)) {
            settingNodes.push(makeSetting(settings[key]));
        }
        return settingNodes;
    }

    return (
        <SortableListItem
            key={props.dataProvider.getItemDelegate().getId()}
            id={props.dataProvider.getItemDelegate().getId()}
            itemKind="provider"
            itemType={props.dataProvider.getType()}
            title={<EditName item={props.dataProvider} />}
            startAdornment={<StartActions dataProvider={props.dataProvider} />}
            endAdornment={<EndActions dataProvider={props.dataProvider} />}
                        headerClassNames={
                                isErrorOrInvalid
                                        ? "bg-danger-canvas!"
                                        : status === DataProviderStatus.DASHBOARD_SETTING_UNAVAILABLE
                                            ? "bg-info-canvas!"
                                            : undefined
                        }
        >
            <div className="bg-neutral/20 relative">
                <ErrorOverlay itemDelegate={props.dataProvider.getItemDelegate()} isExpanded={isExpanded} />
                <div
                    className={resolveClassNames(
                        "[&>*:nth-child(4n-2)]:bg-surface [&>*:nth-child(4n-3)]:bg-surface text-body-sm border-neutral-subtle grid grid-cols-[auto_1fr] items-stretch border",
                        {
                            hidden: !isExpanded,
                        },
                    )}
                >
                    {makeSettings(props.dataProvider.getSettingsContextDelegate().getSettings())}
                </div>
            </div>
        </SortableListItem>
    );
}

type StartActionProps = {
    dataProvider: DataProvider<any, any>;
};

function StartActions(props: StartActionProps): React.ReactNode {
    const isExpanded = usePublishSubscribeTopicValue(props.dataProvider.getItemDelegate(), ItemDelegateTopic.EXPANDED);

    function handleToggleExpanded() {
        props.dataProvider.getItemDelegate().setExpanded(!isExpanded);
    }
    return (
        <div className="flex items-center">
            <Tooltip content={isExpanded ? "Hide settings" : "Show settings"} side="bottom">
                <Button
                    onClick={handleToggleExpanded}
                    aria-label={isExpanded ? "Hide settings" : "Show settings"}
                    variant="ghost"
                    tone="neutral"
                    size="small"
                    iconOnly
                >
                    {isExpanded ? <ExpandLess style={{ fontSize: 16 }} /> : <ExpandMore style={{ fontSize: 16 }} />}
                </Button>
            </Tooltip>
            <VisibilityToggle item={props.dataProvider} />
        </div>
    );
}

type EndActionProps = {
    dataProvider: DataProvider<any, any>;
};

function EndActions(props: EndActionProps): React.ReactNode {
    const status = usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.STATUS);
    const statusMessages = usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.STATUS_MESSAGES);
    const progressMessage = usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.PROGRESS_MESSAGE);
    const isSubordinated = usePublishSubscribeTopicValue(props.dataProvider, DataProviderTopic.SUBORDINATED);
    const deserializationErrors = usePublishSubscribeTopicValue(
        props.dataProvider.getItemDelegate(),
        ItemDelegateTopic.DESERIALIZATION_ERRORS,
    );

    // Each status gets its own key, so its tooltip is mounted anew when the status changes. Otherwise React keeps
    // the same tooltip and only swaps the element it is attached to (e.g. the loading spinner for the success icon),
    // and Base UI's tooltip trigger keeps listening for the mouse on the replaced element - the tooltip never opens.
    function makeStatus(): React.ReactNode {
        if (isSubordinated) {
            return (
                <Tooltip key="subordinated" content="Subordinated" side="bottom">
                    <Difference style={{ fontSize: 16 }} />
                </Tooltip>
            );
        }
        if (status === DataProviderStatus.LOADING) {
            return (
                <Tooltip key="loading" content={progressMessage ?? "Loading"} side="bottom">
                    <div className="gap-x-2xs flex min-w-0 items-center">
                        <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                            {progressMessage}
                        </span>
                        <CircularProgress size={16} />
                    </div>
                </Tooltip>
            );
        }
        if (status === DataProviderStatus.ERROR) {
            const error = props.dataProvider.getError();
            if (!error) {
                return (
                    <Tooltip key="error" content="Error" side="bottom">
                        <Error className="text-danger-subtle" style={{ fontSize: 16 }} />
                    </Tooltip>
                );
            }

            if (typeof error === "string") {
                return (
                    <Tooltip key="error" content={error} side="bottom">
                        <Error className="text-danger-subtle" style={{ fontSize: 16 }} />
                    </Tooltip>
                );
            } else {
                const statusMessage = error as StatusMessage;
                return (
                    <Tooltip key="error" content={statusMessage.message} side="bottom">
                        <Error className="text-danger-subtle" style={{ fontSize: 16 }} />
                    </Tooltip>
                );
            }
        }
        if (
            status === DataProviderStatus.INVALID_SETTINGS ||
            status === DataProviderStatus.DASHBOARD_SETTING_UNAVAILABLE
        ) {
            let errorMessage = "Invalid settings";
            const settings = props.dataProvider.getSettingsContextDelegate();
            const invalidSettings = settings.getInvalidSettings({ excludeDashboardControlled: true });
            const unavailableSettings = settings.getUnavailableDashboardSettings();

            if (invalidSettings.length > 0) {
                errorMessage += `: ${invalidSettings.join(", ")}`;
            }
            errorMessage += ".";

            errorMessage += "\nClick to show the settings.";

            return (
                <>
                    {status === DataProviderStatus.INVALID_SETTINGS && (
                        <Tooltip key="invalid-settings" content={errorMessage} side="bottom">
                            <Button
                                onClick={() => props.dataProvider.getItemDelegate().setExpanded(true)}
                                variant="ghost"
                                tone="danger"
                                size="small"
                                iconOnly
                                aria-label="Invalid settings - show the settings"
                            >
                                <Block style={{ fontSize: 16 }} />
                            </Button>
                        </Tooltip>
                    )}
                    {unavailableSettings.length > 0 && (
                        <Tooltip
                            key="dashboard-setting-unavailable"
                            content={`Dashboard setting unavailable: ${unavailableSettings.join(", ")}. Click to show the settings.`}
                            side="bottom"
                        >
                            <Button
                                onClick={() => props.dataProvider.getItemDelegate().setExpanded(true)}
                                variant="ghost"
                                tone="accent"
                                size="small"
                                iconOnly
                                aria-label="Unavailable dashboard settings - show the settings"
                            >
                                <Block className="text-info-subtle" style={{ fontSize: 16 }} />
                            </Button>
                        </Tooltip>
                    )}
                </>
            );
        }
        if (status === DataProviderStatus.SUCCESS) {
            return (
                <Tooltip key="success" content="Successfully loaded" side="bottom">
                    <CheckCircle className="text-success-subtle" style={{ fontSize: 16 }} />
                </Tooltip>
            );
        }
        return null;
    }

    let deserializationErrorBadge: React.ReactNode = null;
    if (deserializationErrors.length > 0) {
        deserializationErrorBadge = <ErrorBadge numErrors={deserializationErrors.length} />;
    }

    return (
        <>
            {deserializationErrorBadge}
            <StatusMessages statusMessages={statusMessages} />
            {makeStatus()}
            <RemoveItemButton item={props.dataProvider} />
        </>
    );
}
