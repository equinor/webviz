import type { QueryFunctionContext, QueryKey } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import type { LogDetails, ModuleInstanceLog } from "@framework/ModuleInstanceLog";
import { withRequestLogging } from "@modules/_shared/utils/withRequestLogging";

type LoggedEntry = { severity: "debug" | "info" | "warn" | "error"; message: string; details?: LogDetails };

function makeLogger(): { logger: ModuleInstanceLog; entries: LoggedEntry[] } {
    const entries: LoggedEntry[] = [];
    const logger: ModuleInstanceLog = {
        debug: (message, details) => entries.push({ severity: "debug", message, details }),
        info: (message, details) => entries.push({ severity: "info", message, details }),
        warn: (message, details) => entries.push({ severity: "warn", message, details }),
        error: (message, details) => entries.push({ severity: "error", message, details }),
    };
    return { logger, entries };
}

function makeContext(signal: AbortSignal = new AbortController().signal): QueryFunctionContext<QueryKey> {
    return { queryKey: ["test"], signal, meta: undefined } as unknown as QueryFunctionContext<QueryKey>;
}

function runQueryFn(options: { queryFn?: unknown }, context: QueryFunctionContext<QueryKey>): Promise<unknown> {
    return (options.queryFn as (context: QueryFunctionContext<QueryKey>) => Promise<unknown>)(context);
}

describe("withRequestLogging", () => {
    it("logs the start and the success of a request, with its duration and back-end warnings", async () => {
        const { logger, entries } = makeLogger();
        const data = { value: [1, 2], warnings: ["Realizations 3 missing"] };
        const options = withRequestLogging({ queryKey: ["test"], queryFn: async () => data }, logger, "vector A");

        await expect(runQueryFn(options, makeContext())).resolves.toBe(data);

        expect(entries.map((entry) => [entry.severity, entry.message])).toEqual([
            ["debug", "Requesting vector A"],
            ["info", "Loaded vector A"],
            ["warn", "vector A: Realizations 3 missing"],
        ]);
        expect(entries[1].details?.duration).toMatch(/^\d+\.\d s$/);
    });

    it("logs a failed request and rethrows its error", async () => {
        const { logger, entries } = makeLogger();
        const error = new Error("Boom");
        const options = withRequestLogging(
            {
                queryKey: ["test"],
                queryFn: async () => {
                    throw error;
                },
            },
            logger,
            "vector A",
        );

        await expect(runQueryFn(options, makeContext())).rejects.toBe(error);

        expect(entries.map((entry) => [entry.severity, entry.message])).toEqual([
            ["debug", "Requesting vector A"],
            ["error", "Failed to load vector A: Boom"],
        ]);
    });

    it("logs an aborted request as cancelled instead of failed", async () => {
        const { logger, entries } = makeLogger();
        const abortController = new AbortController();
        const options = withRequestLogging(
            {
                queryKey: ["test"],
                queryFn: async () => {
                    abortController.abort();
                    throw new Error("Aborted");
                },
            },
            logger,
            "vector A",
        );

        await expect(runQueryFn(options, makeContext(abortController.signal))).rejects.toThrow("Aborted");

        expect(entries.map((entry) => [entry.severity, entry.message])).toEqual([
            ["debug", "Requesting vector A"],
            ["debug", "Cancelled request for vector A"],
        ]);
    });

    it("keeps the query key and the other options", () => {
        const { logger } = makeLogger();
        const queryFn = async () => 1;
        const options = withRequestLogging({ queryKey: ["vector", "A"], queryFn, staleTime: 100 }, logger, "A");

        expect(options.queryKey).toEqual(["vector", "A"]);
        expect(options.staleTime).toBe(100);
        expect(options.queryFn).not.toBe(queryFn);
    });

    it("returns the options unchanged without a logger", () => {
        const options = { queryKey: ["test"], queryFn: async () => 1 };

        expect(withRequestLogging(options, null, "vector A")).toBe(options);
    });
});
