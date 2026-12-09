import { describe, expect, it } from "vitest";

import { ModuleInstanceStatusWriter } from "@framework/internal/ModuleInstanceStatusWriter";
import { countStatusEntries } from "@framework/internal/statusEntryUtils";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import type { ModuleStatusManager, Status } from "@framework/ModuleInstanceStatus";
import type { LogDetails, ModuleLogger } from "@framework/ModuleLogger";

type LoggedEntry = { severity: "debug" | "info" | "warn" | "error"; message: string; details?: LogDetails };

function makeLogger(): { logger: ModuleLogger; entries: LoggedEntry[] } {
    const entries: LoggedEntry[] = [];
    const logger: ModuleLogger = {
        debug: (message, details) => entries.push({ severity: "debug", message, details }),
        info: (message, details) => entries.push({ severity: "info", message, details }),
        warn: (message, details) => entries.push({ severity: "warn", message, details }),
        error: (message, details) => entries.push({ severity: "error", message, details }),
    };
    return { logger, entries };
}

const noopStatusManager: ModuleStatusManager = {
    setGroup: () => {},
    clearGroup: () => {},
};

function makeRenderingWriter(logger: ModuleLogger | null) {
    const writer = new ModuleInstanceStatusWriter(noopStatusManager, ["data"], true, logger);

    // Like `useStatusWriter`: reset on render, publish after it
    return function render(write: (statusWriter: ModuleInstanceStatusWriter) => void) {
        writer.beginRender(["data"], true, logger);
        write(writer);
        writer.publish();
    };
}

describe("ModuleInstanceStatusWriter logging", () => {
    it("logs only opted-in statuses once while they remain present", () => {
        const { logger, entries } = makeLogger();
        const render = makeRenderingWriter(logger);
        function writeStatuses(writer: ModuleInstanceStatusWriter) {
            writer.addWarning("Request warning");
            writer.addWarning("Missing vector", { log: true });
        }

        render(writeStatuses);
        render(writeStatuses);
        expect(entries.map((entry) => entry.message)).toEqual(["Missing vector"]);

        render(() => {});
        render(writeStatuses);
        expect(entries.map((entry) => entry.message)).toEqual(["Missing vector", "Missing vector"]);
    });

    it("logs errors and warnings once with their details, and never action required", () => {
        const { logger, entries } = makeLogger();
        const render = makeRenderingWriter(logger);
        function writeStatuses(writer: ModuleInstanceStatusWriter) {
            writer.addRetryableError("Service unavailable", undefined, {
                additionalInfo: { statusCode: 503 },
                log: true,
            });
            writer.addError("Delta ensembles cannot be used with RAW resampling frequency", { log: true });
            writer.addWarning("Realization 3 is missing", { log: true });
            writer.flagActionRequired("No ensemble selected", { log: true });
        }

        render(writeStatuses);
        render(writeStatuses);

        expect(entries).toEqual([
            { severity: "error", message: "Service unavailable", details: { statusCode: 503 } },
            {
                severity: "error",
                message: "Delta ensembles cannot be used with RAW resampling frequency",
                details: undefined,
            },
            { severity: "warn", message: "Realization 3 is missing", details: undefined },
        ]);
    });

    it("logs a status again after it was absent", () => {
        const { logger, entries } = makeLogger();
        const render = makeRenderingWriter(logger);
        function writeWarning(writer: ModuleInstanceStatusWriter) {
            writer.addWarning("Realization 3 is missing", { log: true });
        }
        function writeNothing() {}

        render(writeWarning);
        render(writeNothing);
        render(writeWarning);

        expect(entries).toHaveLength(2);
    });

    it("logs nothing without a logger", () => {
        const { entries } = makeLogger();
        const render = makeRenderingWriter(null);

        render(function writeError(writer) {
            writer.addError("Failed", { log: true });
        });

        expect(entries).toHaveLength(0);
    });

    it("logs each new status of a callback writer as it is added", () => {
        const { logger, entries } = makeLogger();
        const writer = new ModuleInstanceStatusWriter(noopStatusManager, ["callbacks"], false, logger);
        writer.publish();

        writer.addWarning("First", { log: true });
        writer.addWarning("Second", { log: true });

        expect(entries.map((entry) => entry.message)).toEqual(["First", "Second"]);
    });
});

describe("dashboard-setting status", () => {
    it("publishes the status without logging it", () => {
        const published: Status[][] = [];
        const manager: ModuleStatusManager = {
            setGroup: (_key, statuses) => published.push([...statuses]),
            clearGroup: () => {},
        };
        const { logger, entries } = makeLogger();
        const writer = new ModuleInstanceStatusWriter(manager, ["settings"], true, logger);

        writer.flagDashboardSettingUnavailable("Unavailable", { log: true });
        writer.publish();

        expect(published[0][0]).toMatchObject({
            category: StatusCategory.DASHBOARD_SETTING_UNAVAILABLE,
            message: "Unavailable",
        });
        expect(entries).toEqual([]);
    });

    it("counts an unavailable dashboard value separately from errors", () => {
        const counts = countStatusEntries([
            {
                id: "dashboard-setting",
                identity: "dashboard-setting",
                groupKey: ["settings"],
                category: StatusCategory.DASHBOARD_SETTING_UNAVAILABLE,
                message: "Dashboard value is not available here",
                additionalInfo: null,
                canRetry: false,
                stack: null,
            },
        ]);

        expect(counts).toMatchObject({ numDashboardSettingsUnavailable: 1, numErrors: 0 });
    });
});
