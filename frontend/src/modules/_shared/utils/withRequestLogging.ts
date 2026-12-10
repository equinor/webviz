import type { QueryFunction, QueryFunctionContext, QueryKey } from "@tanstack/react-query";
import { CancelledError } from "@tanstack/react-query";
import { isObject } from "lodash-es";

import type { ModuleInstanceLog } from "@framework/ModuleInstanceLog";
import { ApiErrorHelper } from "@framework/utils/ApiErrorHelper";
import { makeApiErrorDetails } from "@modules/_shared/utils/reportErrors";

/**
 * Logs every request of a query to the module's log: when it starts, succeeds (with its duration and any back-end
 * warnings), fails or is cancelled. Results served from the cache don't make a request, so they are not logged.
 *
 * Wraps the query function only, so the query key - and with it caching - is unchanged. Get the logger with
 * `get(CurrentModuleLoggerAtom)` in atoms, or `context.getLogger()` in components. Without a logger or a query
 * function, the options are returned unchanged.
 *
 * TanStack runs one request for all observers of a query key, so a request shared by several module instances is
 * logged in only one of them.
 */
export function withRequestLogging<TOptions extends { queryFn?: unknown }>(
    options: TOptions,
    logger: ModuleInstanceLog | null,
    label: string,
): TOptions {
    if (!logger || typeof options.queryFn !== "function") {
        return options;
    }
    const moduleLogger = logger;
    const queryFn = options.queryFn as QueryFunction<unknown, QueryKey>;

    async function queryFnWithRequestLogging(context: QueryFunctionContext<QueryKey>): Promise<unknown> {
        const startMs = performance.now();
        moduleLogger.debug(`Requesting ${label}`);

        try {
            const data = await queryFn(context);
            moduleLogger.info(`Loaded ${label}`, { duration: formatDuration(performance.now() - startMs) });
            for (const warning of getBackendWarnings(data)) {
                moduleLogger.warn(`${label}: ${warning}`);
            }
            return data;
        } catch (error) {
            logRequestError(moduleLogger, label, error, context.signal, performance.now() - startMs);
            throw error;
        }
    }

    return { ...options, queryFn: queryFnWithRequestLogging };
}

function logRequestError(
    logger: ModuleInstanceLog,
    label: string,
    error: unknown,
    signal: AbortSignal,
    durationMs: number,
): void {
    const apiErrorHelper = error instanceof Error ? ApiErrorHelper.fromError(error) : null;
    if (signal.aborted || error instanceof CancelledError || apiErrorHelper?.isCancelled()) {
        logger.debug(`Cancelled request for ${label}`);
        return;
    }

    const durationDetails = { duration: formatDuration(durationMs) };
    if (!apiErrorHelper) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Failed to load ${label}: ${message}`, durationDetails);
        return;
    }

    logger.error(`Failed to load ${label}: ${apiErrorHelper.makeUserFacingMessage()}`, {
        ...makeApiErrorDetails(apiErrorHelper),
        ...durationDetails,
    });
}

function formatDuration(durationMs: number): string {
    return `${(durationMs / 1000).toFixed(1)} s`;
}

/**
 * Warnings returned by the back-end with the data, for queries created with `withWarnings()`.
 */
function getBackendWarnings(data: unknown): string[] {
    if (!isObject(data) || !("warnings" in data) || !Array.isArray(data.warnings)) {
        return [];
    }
    return data.warnings.filter((warning): warning is string => typeof warning === "string");
}
