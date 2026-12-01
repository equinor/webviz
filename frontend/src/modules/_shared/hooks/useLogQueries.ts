import React from "react";

import { CancelledError } from "@tanstack/react-query";
import { isObject } from "lodash-es";

import type { ModuleSideContext } from "@framework/ModuleContext";
import { ApiErrorHelper } from "@framework/utils/ApiErrorHelper";
import { makeApiErrorDetails } from "@modules/_shared/utils/reportErrors";

/**
 * The parts of a query result needed to log its requests, e.g. a `UseQueryResult` or `QueryObserverResult`.
 */
export type LoggableQueryResult = {
    fetchStatus: "fetching" | "paused" | "idle";
    data: unknown;
    dataUpdatedAt: number;
    error: Error | null;
    errorUpdateCount: number;
};

/** Names the query at the given index in the log, since query results don't carry their endpoint */
export type QueryLogLabel = string | ((index: number) => string);

type TrackedQueryState = {
    isFetching: boolean;
    fetchStartedMs: number | null;
    dataUpdatedAt: number;
    errorUpdateCount: number;
};

/**
 * Logs the requests of the given queries to the module's log: when a request starts, succeeds (with its duration
 * and any back-end warnings), fails or is cancelled. Results served from the cache without a request are not
 * logged. Queries are tracked by their index in `queryResults`.
 */
export function useLogQueries(
    context: Pick<ModuleSideContext<any>, "getLogger">,
    queryResults: readonly LoggableQueryResult[],
    label: QueryLogLabel,
): void {
    const logger = context.getLogger();
    const trackedStatesRef = React.useRef<Map<number, TrackedQueryState>>(new Map());

    React.useEffect(function logQueryTransitions() {
        const trackedStates = trackedStatesRef.current;

        queryResults.forEach(function logQueryTransition(queryResult, index) {
            const queryLabel = typeof label === "string" ? label : label(index);
            const isFetching = queryResult.fetchStatus === "fetching";
            const previousState = trackedStates.get(index);
            const nowMs = Date.now();

            const nextState: TrackedQueryState = {
                isFetching,
                fetchStartedMs: previousState?.fetchStartedMs ?? null,
                dataUpdatedAt: queryResult.dataUpdatedAt,
                errorUpdateCount: queryResult.errorUpdateCount,
            };
            trackedStates.set(index, nextState);

            if (isFetching && !previousState?.isFetching) {
                nextState.fetchStartedMs = nowMs;
                logger.debug(`Requesting ${queryLabel}`);
                return;
            }

            if (isFetching || !previousState?.isFetching) {
                return;
            }

            const durationDetails: Record<string, string> =
                previousState.fetchStartedMs !== null
                    ? { duration: formatDuration(nowMs - previousState.fetchStartedMs) }
                    : {};
            nextState.fetchStartedMs = null;

            if (queryResult.dataUpdatedAt > previousState.dataUpdatedAt) {
                logger.info(`Loaded ${queryLabel}`, durationDetails);
                for (const warning of getBackendWarnings(queryResult.data)) {
                    logger.warn(`${queryLabel}: ${warning}`);
                }
                return;
            }

            if (queryResult.errorUpdateCount > previousState.errorUpdateCount && queryResult.error) {
                logQueryError(queryLabel, queryResult.error, durationDetails);
                return;
            }

            // The fetch ended without new data or a new error, so it was cancelled
            logger.debug(`Cancelled request for ${queryLabel}`);
        });

        for (const index of trackedStates.keys()) {
            if (index >= queryResults.length) {
                trackedStates.delete(index);
            }
        }

        function logQueryError(queryLabel: string, error: Error, durationDetails: Record<string, string>) {
            const apiErrorHelper = ApiErrorHelper.fromError(error);
            if (error instanceof CancelledError || apiErrorHelper?.isCancelled()) {
                logger.debug(`Cancelled request for ${queryLabel}`);
                return;
            }

            if (!apiErrorHelper) {
                logger.error(`Failed to load ${queryLabel}: ${error.message}`, durationDetails);
                return;
            }

            logger.error(`Failed to load ${queryLabel}: ${apiErrorHelper.makeUserFacingMessage()}`, {
                ...makeApiErrorDetails(apiErrorHelper),
                ...durationDetails,
            });
        }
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
