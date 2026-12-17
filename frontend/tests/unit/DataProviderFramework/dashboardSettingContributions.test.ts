import { describe, expect, test, vi } from "vitest";

import { DashboardSettingsService } from "@framework/DashboardSettings/DashboardSettingsService";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import { TIME_INTERVAL_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/timeInterval";
import {
    SettingManager,
    SettingTopic,
} from "@modules/_shared/DataProviderFramework/framework/SettingManager/SettingManager";
import { TimeOrIntervalSetting } from "@modules/_shared/DataProviderFramework/settings/implementations/TimeOrIntervalSetting";
import { SettingRegistry } from "@modules/_shared/DataProviderFramework/settings/SettingRegistry";
import { makeTimePointDpfDashboardSettingAdapter } from "@modules/_shared/DataProviderFramework/settings/SettingRegistry/dashboardSettingAdapters";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";

describe("Dashboard setting contributions", () => {
    test("an interval offered by only one layer is unavailable elsewhere, not replaced by a local interval", () => {
        const service = new DashboardSettingsService();
        const interval = service.addSetting(TIME_INTERVAL_DASHBOARD_SETTING);
        const fence = SettingRegistry.makeSetting(Setting.TIME_INTERVAL);
        const surface = SettingRegistry.makeSetting(Setting.TIME_INTERVAL);
        fence.setValueConstraints(["2018-01-01/2019-01-01"]);
        surface.setValueConstraints(["2018-01-01/2020-01-01"]);
        fence.connectDashboardSettingsService(service);
        surface.connectDashboardSettingsService(service);

        interval.setValue("2018-01-01/2020-01-01");
        expect(surface.getValue()).toBe("2018-01-01/2020-01-01");
        expect(fence.getValue()).toBeNull();
        expect(fence.isValueValid()).toBe(false);

        fence.updateAttributes({ visible: false });
        expect(interval.getConstraints()).toEqual(["2018-01-01/2020-01-01"]);
        surface.setValueConstraints(["NO_TIME"]);
        expect(interval.getConstraints()).toEqual([]);
        expect(surface.isDashboardControlled()).toBe(false);
    });

    test("are withdrawn while the setting is hidden, and restored once it is shown again", () => {
        const dashboardSettingsService = new DashboardSettingsService();
        const time = dashboardSettingsService.addSetting(TIME_DASHBOARD_SETTING);
        const setting = new SettingManager({
            type: Setting.TIME_POINT,
            label: "Time Point",
            defaultValue: null,
            customSettingImplementation: new TimeOrIntervalSetting(),
            dashboardSettingAdapter: makeTimePointDpfDashboardSettingAdapter(),
        });

        setting.setValueConstraints(["2018-01-01T00:00:00", "2019-01-01T00:00:00"]);
        setting.connectDashboardSettingsService(dashboardSettingsService);
        expect(time.getConstraints()).toEqual([Date.UTC(2018, 0, 1), Date.UTC(2019, 0, 1)]);

        setting.updateAttributes({ visible: false });
        expect(time.getConstraints()).toEqual([]);

        // A hidden setting still resolving its options must not hold the dashboard setting pending either
        setting.setLoading(true);
        expect(time.isSettling()).toBe(false);
        setting.setLoading(false);
        expect(time.getConstraints()).toEqual([]);

        setting.updateAttributes({ visible: true });
        expect(time.getConstraints()).toEqual([Date.UTC(2018, 0, 1), Date.UTC(2019, 0, 1)]);
    });

    test("are withdrawn once the setting is destroyed, which then no longer follows the dashboard setting", () => {
        const dashboardSettingsService = new DashboardSettingsService();
        const time = dashboardSettingsService.addSetting(TIME_DASHBOARD_SETTING);
        const setting = new SettingManager({
            type: Setting.TIME_POINT,
            label: "Time Point",
            defaultValue: null,
            customSettingImplementation: new TimeOrIntervalSetting(),
            dashboardSettingAdapter: makeTimePointDpfDashboardSettingAdapter(),
        });
        setting.setValueConstraints(["2018-01-01T00:00:00", "2019-01-01T00:00:00"]);
        setting.connectDashboardSettingsService(dashboardSettingsService);
        expect(time.getSourceCount()).toBe(1);

        const onValueChange = vi.fn();
        setting.getPublishSubscribeDelegate().makeSubscriberFunction(SettingTopic.VALUE)(onValueChange);

        setting.beforeDestroy();

        expect(time.getSourceCount()).toBe(0);
        expect(time.getConstraints()).toEqual([]);

        // Neither a changed dashboard value nor re-adding the dashboard setting reaches the destroyed setting
        time.setValue(Date.UTC(2019, 0, 1));
        dashboardSettingsService.removeSetting(TIME_DASHBOARD_SETTING);
        const readdedTime = dashboardSettingsService.addSetting(TIME_DASHBOARD_SETTING);
        expect(readdedTime.getSourceCount()).toBe(0);
        expect(onValueChange).not.toHaveBeenCalled();
    });

    test("leave an interval-only time setting editable, with its own value, while the dashboard time is active", () => {
        const dashboardSettingsService = new DashboardSettingsService();
        dashboardSettingsService.addSetting(TIME_DASHBOARD_SETTING);
        const setting = new SettingManager({
            type: Setting.TIME_OR_INTERVAL,
            label: "Time or Interval",
            defaultValue: null,
            customSettingImplementation: new TimeOrIntervalSetting(),
            dashboardSettingAdapter: makeTimePointDpfDashboardSettingAdapter(),
        });
        setting.connectDashboardSettingsService(dashboardSettingsService);
        const onDashboardControlledChange = vi.fn();
        setting.getPublishSubscribeDelegate().makeSubscriberFunction(SettingTopic.IS_DASHBOARD_CONTROLLED)(
            onDashboardControlledChange,
        );
        expect(setting.isDashboardControlled()).toBe(true);

        const firstInterval = "2018-01-01T00:00:00/2019-01-01T00:00:00";
        const secondInterval = "2019-01-01T00:00:00/2020-01-01T00:00:00";
        setting.setValueConstraints([firstInterval, secondInterval]);

        expect(setting.isDashboardControlled()).toBe(false);
        expect(onDashboardControlledChange).toHaveBeenCalled();
        expect(setting.getValue()).toBe(firstInterval);

        setting.setValue(secondInterval);
        expect(setting.getValue()).toBe(secondInterval);
        expect(setting.isDashboardControlled()).toBe(false);
    });
});
