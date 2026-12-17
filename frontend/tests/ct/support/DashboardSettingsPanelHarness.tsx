import React from "react";

import { DashboardSettingsService } from "@framework/DashboardSettings/DashboardSettingsService";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import "@framework/DashboardSettings/registerAllSettings";
import { ActiveDashboardContext } from "@framework/internal/components/ActiveDashboardBoundary";
import { ActiveSessionContext } from "@framework/internal/components/ActiveSessionBoundary";
import { DashboardSettingsPanel } from "@framework/internal/components/LeftSettingsPanel/private-components/dashboardSettingsPanel";
import type { Dashboard } from "@framework/internal/Dashboard";
import { PrivateWorkbenchSettings } from "@framework/internal/PrivateWorkbenchSettings";
import type { PrivateWorkbenchSession } from "@framework/internal/WorkbenchSession/PrivateWorkbenchSession";
import { PublishSubscribeDelegate } from "@lib/utils/PublishSubscribeDelegate";
import { SettingRegistry } from "@modules/_shared/DataProviderFramework/settings/SettingRegistry";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";

/**
 * Browser-side harness rendering the dashboard settings panel with the dashboard time active, and a source of it
 * that is stuck recomputing its options - so the setting never settles.
 */
export function DashboardSettingsPanelHarness(): React.JSX.Element {
    const [{ dashboard, session }] = React.useState(() => {
        const dashboardSettingsService = new DashboardSettingsService();
        const time = dashboardSettingsService.addSetting(TIME_DASHBOARD_SETTING);
        const handle = time.registerConstraintSource("stuck-source");
        handle.updateConstraints([Date.UTC(2018, 0, 1), Date.UTC(2019, 0, 1)]);
        handle.markPending();

        const interval = SettingRegistry.makeSetting(Setting.TIME_INTERVAL);
        interval.setValueConstraints([
            "2018-01-01T00:00:00/2019-01-01T00:00:00",
            "2019-01-01T00:00:00/2020-01-01T00:00:00",
        ]);
        interval.connectDashboardSettingsService(dashboardSettingsService);

        const dashboard = { getDashboardSettingsService: () => dashboardSettingsService } as unknown as Dashboard;
        const workbenchSettings = new PrivateWorkbenchSettings();
        // Not in snapshot mode
        const session = {
            getWorkbenchSettings: () => workbenchSettings,
            getPublishSubscribeDelegate: () => new PublishSubscribeDelegate(),
            makeSnapshotGetter: () => () => false,
        } as unknown as PrivateWorkbenchSession;

        return { dashboard, session };
    });

    return (
        <ActiveSessionContext.Provider value={session}>
            <ActiveDashboardContext.Provider value={dashboard}>
                <DashboardSettingsPanel onClose={() => {}} />
            </ActiveDashboardContext.Provider>
        </ActiveSessionContext.Provider>
    );
}
