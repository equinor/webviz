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
    openSettings: () => void;
} {
    const { dashboard } = useDashboard();
    const activeModuleInstanceId = usePublishSubscribeTopicValue(dashboard, DashboardTopic.ACTIVE_MODULE_INSTANCE_ID);
    const guiMessageBroker = workbench.getGuiMessageBroker();
    const isCollapsed = useGuiValue(guiMessageBroker, GuiState.LeftSettingsPanelIsCollapsed);
    const content = useGuiValue(guiMessageBroker, GuiState.LeftSettingsPanelContent);
    const setContent = useSetGuiState(guiMessageBroker, GuiState.LeftSettingsPanelContent);
    const setIsCollapsed = useSetGuiState(guiMessageBroker, GuiState.LeftSettingsPanelIsCollapsed);

    function openSettings() {
        dashboard.setActiveModuleInstanceId(moduleInstanceId);
        setContent(LeftSettingsPanelContent.ModuleSettings);
        setIsCollapsed(false);
    }

    return {
        areSettingsVisible:
            !isCollapsed &&
            content === LeftSettingsPanelContent.ModuleSettings &&
            activeModuleInstanceId === moduleInstanceId,
        openSettings,
    };
}
