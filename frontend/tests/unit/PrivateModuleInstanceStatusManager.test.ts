import { describe, expect, it, vi } from "vitest";

import { PrivateModuleInstanceStatusManager } from "@framework/internal/PrivateModuleInstanceStatusManager";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";

describe("PrivateModuleInstanceStatusManager retries", () => {
    it("retries a failed operation reported by several contributors once", () => {
        const manager = new PrivateModuleInstanceStatusManager();
        const retryFromView = vi.fn();
        const retryFromSettings = vi.fn();
        const retryOtherOperation = vi.fn();
        const failure = {
            category: StatusCategory.RETRYABLE_ERROR,
            message: "Service unavailable",
            key: "GET failure-1",
        };

        manager.setGroup(["view", "a"], [{ ...failure, retry: retryFromView }], false);
        manager.setGroup(
            ["settings", "b"],
            [
                { ...failure, retry: retryFromSettings },
                { ...failure, key: "GET failure-2", retry: retryOtherOperation },
            ],
            false,
        );

        manager.retry(manager.getStatusEntries()[0].id);
        expect(retryFromView.mock.calls.length + retryFromSettings.mock.calls.length).toBe(1);
        expect(retryOtherOperation).not.toHaveBeenCalled();

        retryFromView.mockClear();
        retryFromSettings.mockClear();
        manager.retryAll();
        expect(retryFromView.mock.calls.length + retryFromSettings.mock.calls.length).toBe(1);
        expect(retryOtherOperation).toHaveBeenCalledTimes(1);
    });
});
