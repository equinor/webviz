import { GuiState, LeftSettingsPanelContent, useGuiValue, useSetGuiState } from "@framework/GuiMessageBroker";
import { useDashboard } from "@framework/internal/components/DashboardContext";
import { DashboardTopic } from "@framework/internal/Dashboard";
import type { Workbench } from "@framework/Workbench";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";

export function useModuleSettingsNavigation(
    workbench: Workbench,
    moduleInstanceId: string,
): {
    areSettingsVisible: boolean;
    /** This module's settings and the dashboard settings panel are both shown */
    areDashboardSettingsVisible: boolean;
    openSettings: () => void;
    /** Opens this module's settings with the dashboard settings panel above them */
    openDashboardSettings: () => void;
} {
    const { dashboard } = useDashboard();
    const activeModuleInstanceId = usePublishSubscribeTopicValue(dashboard, DashboardTopic.ACTIVE_MODULE_INSTANCE_ID);
    const guiMessageBroker = workbench.getGuiMessageBroker();
    const isCollapsed = useGuiValue(guiMessageBroker, GuiState.LeftSettingsPanelIsCollapsed);
    const content = useGuiValue(guiMessageBroker, GuiState.LeftSettingsPanelContent);
    const isDashboardSettingsPanelVisible = useGuiValue(guiMessageBroker, GuiState.DashboardSettingsPanelVisible);
    const setContent = useSetGuiState(guiMessageBroker, GuiState.LeftSettingsPanelContent);
    const setIsCollapsed = useSetGuiState(guiMessageBroker, GuiState.LeftSettingsPanelIsCollapsed);
    const setIsDashboardSettingsPanelVisible = useSetGuiState(guiMessageBroker, GuiState.DashboardSettingsPanelVisible);

    function openSettings() {
        dashboard.setActiveModuleInstanceId(moduleInstanceId);
        setContent(LeftSettingsPanelContent.ModuleSettings);
        setIsCollapsed(false);
    }

    function openDashboardSettings() {
        openSettings();
        setIsDashboardSettingsPanelVisible(true);
    }

    const areSettingsVisible =
        !isCollapsed &&
        content === LeftSettingsPanelContent.ModuleSettings &&
        activeModuleInstanceId === moduleInstanceId;

    return {
        areSettingsVisible,
        areDashboardSettingsVisible: areSettingsVisible && isDashboardSettingsPanelVisible,
        openSettings,
        openDashboardSettings,
    };
}
