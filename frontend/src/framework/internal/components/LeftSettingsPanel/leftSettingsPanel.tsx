import React from "react";

import { Settings, Link } from "@mui/icons-material";

import { GuiState, LeftSettingsPanelContent, useGuiState } from "@framework/GuiMessageBroker";
import { DashboardTopic } from "@framework/internal/Dashboard";
import type { Workbench } from "@framework/Workbench";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { useActiveDashboard } from "../ActiveDashboardBoundary";

import { CollapseHeader } from "./private-components/collapseHeader";
import { DashboardSettingsPanel } from "./private-components/dashboardSettingsPanel";
import { EmptySettingsPlaceholder } from "./private-components/emptySettingsPlaceholder";
import { ModuleSettingsHeader } from "./private-components/moduleSettingsHeader";
import { ModuleSettingsStack } from "./private-components/moduleSettingsStack";
import { ModuleSyncSettings } from "./private-components/moduleSyncSettings";

type LeftSettingsPanelProps = {
    workbench: Workbench;
};

export function LeftSettingsPanel(props: LeftSettingsPanelProps): React.ReactNode {
    const [isCollapsed, setIsCollapsed] = useGuiState(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelIsCollapsed,
    );
    const [isDashboardControlledSettingsPanelVisible, setIsDashboardSettingsPanelVisible] = useGuiState(
        props.workbench.getGuiMessageBroker(),
        GuiState.DashboardSettingsPanelVisible,
    );
    const [drawerContent, setDrawerContent] = useGuiState(
        props.workbench.getGuiMessageBroker(),
        GuiState.LeftSettingsPanelContent,
    );

    const dashboard = useActiveDashboard();
    const activeModuleInstanceId = usePublishSubscribeTopicValue(dashboard, DashboardTopic.ACTIVE_MODULE_INSTANCE_ID);
    const activeModuleInstance = activeModuleInstanceId ? dashboard.getModuleInstance(activeModuleInstanceId) : null;

    function handleSetDrawerContent(content: string) {
        if (content === LeftSettingsPanelContent.ModuleSettings || content === LeftSettingsPanelContent.SyncSettings) {
            setDrawerContent(content);
            return;
        }
        setDrawerContent(LeftSettingsPanelContent.ModuleSettings);
    }

    function handleExpandPanel() {
        setIsCollapsed(false);
    }

    function handleCollapsePanel() {
        setIsCollapsed(true);
    }

    const handleCloseDashboardSettingsPanel = React.useCallback(
        function handleCloseDashboardSettingsPanel() {
            setIsDashboardSettingsPanelVisible(false);
        },
        [setIsDashboardSettingsPanelVisible],
    );

    return (
        <div className="bg-surface flex h-full flex-col overflow-hidden">
            <CollapseHeader
                isCollapsed={isCollapsed}
                onCollapseChange={isCollapsed ? handleExpandPanel : handleCollapsePanel}
            />
            {isDashboardControlledSettingsPanelVisible && !isCollapsed && (
                <DashboardSettingsPanel onClose={handleCloseDashboardSettingsPanel} />
            )}
            <ModuleSettingsHeader
                activeTab={drawerContent}
                availableTabs={{
                    [LeftSettingsPanelContent.ModuleSettings]: {
                        title: "Module Settings",
                        icon: <Settings fontSize="small" />,
                    },
                    [LeftSettingsPanelContent.SyncSettings]: {
                        title: "Sync Settings",
                        icon: <Link fontSize="small" />,
                    },
                }}
                activeModuleInstance={activeModuleInstance}
                isCollapsed={isCollapsed}
                onTabChange={handleSetDrawerContent}
            />
            <>
                <ModuleSyncSettings
                    workbench={props.workbench}
                    visible={!isCollapsed && drawerContent === LeftSettingsPanelContent.SyncSettings}
                />
                <div
                    className={resolveClassNames(
                        !isCollapsed && drawerContent === LeftSettingsPanelContent.ModuleSettings
                            ? "flex flex-col"
                            : "hidden",
                        "min-h-0 flex-1",
                        "w-full",
                    )}
                >
                    <ModuleSettingsStack workbench={props.workbench} />
                    {!activeModuleInstanceId && <EmptySettingsPlaceholder text="No module selected" />}
                </div>
            </>
        </div>
    );
}
