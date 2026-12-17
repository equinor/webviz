import { DashboardSettingRegistry } from "../DashboardSettingRegistry";
import { makeOptionListDashboardSettingOptions } from "../utils/optionListDashboardSetting";

// A stored survey pair is one option, not two independently selectable dates.
export const TIME_INTERVAL_DASHBOARD_SETTING = DashboardSettingRegistry.registerDashboardSetting(
    makeOptionListDashboardSettingOptions<string, string>({
        key: "timeInterval",
        label: "Time interval",
        getOptionValue: (interval) => interval,
        getOptionLabel: (interval) => interval,
        compareOptions: (a, b) => a.localeCompare(b),
    }),
);
