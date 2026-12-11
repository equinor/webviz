import { describe, expect, test } from "vitest";

import { BooleanNumberSetting } from "@modules/_shared/DataProviderFramework/settings/implementations/BooleanNumberSetting";
import { SettingRegistry } from "@modules/_shared/DataProviderFramework/settings/SettingRegistry";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";

describe("BooleanNumberSetting", () => {
    test("uses configured defaultValue when within [min, max]", () => {
        const setting = new BooleanNumberSetting({ min: 1, max: 200, defaultValue: { enabled: false, value: 10 } });

        expect(setting.defaultValue).toEqual({ enabled: false, value: 10 });
        expect(setting.fixupValue(null, null)).toEqual({ enabled: false, value: 10 });
        expect(setting.isValueValid({ enabled: true, value: 1 }, null)).toBe(true);
        expect(setting.isValueValid({ enabled: true, value: 0 }, null)).toBe(false);
        expect(setting.fixupValue({ enabled: true, value: 0 }, null)).toEqual({ enabled: true, value: 1 });
    });

    test("throws when defaultValue is outside [min, max]", () => {
        expect(
            () => new BooleanNumberSetting({ min: 1, max: 200, defaultValue: { enabled: false, value: 0 } }),
        ).toThrow();
        expect(
            () => new BooleanNumberSetting({ min: 1, max: 200, defaultValue: { enabled: false, value: 201 } }),
        ).toThrow();
    });

    test("falls back to min when defaultValue is not provided", () => {
        const setting = new BooleanNumberSetting({ min: 5, max: 200 });

        expect(setting.defaultValue).toBeNull();
        expect(setting.fixupValue(null, null)).toEqual({ enabled: false, value: 5 });
    });
});

describe("Setting.CONTOURS registration", () => {
    test("defaults to disabled with increment 10 while allowing values down to 1", () => {
        const setting = SettingRegistry.makeSetting(Setting.CONTOURS);

        expect(setting.getValue()).toEqual({ enabled: false, value: 10 });
        expect(setting.isValueValid()).toBe(true);

        setting.setValue({ enabled: true, value: 1 });
        expect(setting.getValue()).toEqual({ enabled: true, value: 1 });
        expect(setting.isValueValid()).toBe(true);
    });

    test("resolves legacy persisted null to the default value of 10", () => {
        const setting = SettingRegistry.makeSetting(Setting.CONTOURS);

        setting.deserializeValue("null");
        expect(setting.getValue()).toEqual({ enabled: false, value: 10 });
    });
});
