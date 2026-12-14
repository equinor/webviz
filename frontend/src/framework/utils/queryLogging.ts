import React from "react";

import { CancelledError, type QueryKey, type QueryMeta, type QueryObserverResult } from "@tanstack/query-core";
import { isObject } from "lodash-es";

import type { ModuleSideContext } from "@framework/ModuleContext";
import type { LogDetails, ModuleInstanceLog } from "@framework/ModuleInstanceLog";

import { ApiErrorHelper } from "./ApiErrorHelper";
import { isQueryLoading, makeKeyedQueryResult, makeQueryKeyDetails, type KeyedQueryResult } from "./queryUtils";

/**
 * A query to log: a result of the framework's `atomWithQuery`/`atomWithQueries`, or a `useQuery` result with the
 * options it was made with.
 */
export type QueryToLog =
    | KeyedQueryResult<any, any>
    | { result: QueryObserverResult<any, any>; options: { queryKey: QueryKey; meta?: QueryMeta } };

/** What is remembered of a logged query between renders */
export type QueryLogMemory = {
    label: string;
    keyDetails: LogDetails;
    isLoading: boolean;
    /** When loading was first seen, for the approximate duration */
    loadStartMs: number | null;
    dataUpdatedAt: number;
    errorUpdateCount: number;
};

/**
 * Logs what happens to the given queries, as seen in their results: loading, loaded (with back-end warnings), failed,
 * shown from the cache, and no longer followed while loading. Each entry is named after the query's label and has
 * its key's parameters as details. Durations are approximate, measured from the render that first saw loading.
 *
 * Logs after render. Each query is remembered by its key while it is in the list, so the list may change freely.
 * Disabled queries are ignored.
 */
export function useLogQueries(
    context: Pick<ModuleSideContext<any>, "getLogger">,
    queries: readonly QueryToLog[],
): void {
    const logger = context.getLogger();
    const memoriesRef = React.useRef<ReadonlyMap<string, QueryLogMemory>>(new Map());
    const keyedQueries = queries.map(toKeyedQueryResult);

    React.useEffect(function logQueryResultChanges() {
        memoriesRef.current = logQueryChanges(logger, keyedQueries, memoriesRef.current, Date.now());
    });
}

/**
 * Logs the changes of the queries since the given memories, and returns the memories for the next call.
 */
export function logQueryChanges(
    logger: ModuleInstanceLog,
    queries: readonly KeyedQueryResult<any, any>[],
    memories: ReadonlyMap<string, QueryLogMemory>,
    nowMs: number,
): Map<string, QueryLogMemory> {
    const nextMemories = new Map<string, QueryLogMemory>();
    for (const query of queries) {
        if (!query.isEnabled || nextMemories.has(query.queryHash)) {
            continue;
        }
        nextMemories.set(query.queryHash, logQueryChange(logger, query, memories.get(query.queryHash) ?? null, nowMs));
    }

    for (const [queryHash, memory] of memories) {
        if (!nextMemories.has(queryHash) && memory.isLoading) {
            logger.debug(`Stopped following ${memory.label}`, memory.keyDetails);
        }
    }

    return nextMemories;
}

function logQueryChange(
    logger: ModuleInstanceLog,
    query: KeyedQueryResult<any, any>,
    memory: QueryLogMemory | null,
    nowMs: number,
): QueryLogMemory {
    const { label } = query;
    const keyDetails = memory?.keyDetails ?? makeQueryKeyDetails(query.queryKey);
    const hasData = query.data !== undefined && !query.isPlaceholderData;

    if (memory === null && hasData) {
        logger.info(`Showing ${label} from cache`, keyDetails);
        logBackendWarnings(logger, label, query.data, keyDetails);
    }
    if (memory !== null && hasData && query.dataUpdatedAt !== memory.dataUpdatedAt) {
        logger.info(`Loaded ${label}`, {
            ...keyDetails,
            ...makeDurationDetails(memory.loadStartMs, query.dataUpdatedAt),
        });
        logBackendWarnings(logger, label, query.data, keyDetails);
    }
    if (query.error && query.errorUpdateCount !== (memory?.errorUpdateCount ?? 0)) {
        const failure = describeQueryError(query.error);
        if (failure) {
            logger.error(`Failed to load ${label}: ${failure.message}`, {
                ...keyDetails,
                ...failure.details,
                ...makeDurationDetails(memory?.loadStartMs ?? null, query.errorUpdatedAt),
            });
        }
    }

    const isLoading = isQueryLoading(query);
    let loadStartMs = isLoading ? (memory?.loadStartMs ?? null) : null;
    if (isLoading && !memory?.isLoading) {
        logger.debug(`Loading ${label}`, keyDetails);
        loadStartMs = nowMs;
    }

    return {
        label,
        keyDetails,
        isLoading,
        loadStartMs,
        dataUpdatedAt: query.dataUpdatedAt,
        errorUpdateCount: query.errorUpdateCount,
    };
}

function toKeyedQueryResult(query: QueryToLog): KeyedQueryResult<any, any> {
    if ("result" in query && "options" in query) {
        return makeKeyedQueryResult(query.result, query.options);
    }
    return query;
}

function makeDurationDetails(startMs: number | null, endMs: number): LogDetails {
    if (startMs === null || endMs < startMs) {
        return {};
    }
    return { duration: `~${((endMs - startMs) / 1000).toFixed(1)} s` };
}

// The message of a failed request and its error-specific details. The request itself is in the key's details
function describeQueryError(error: Error): { message: string; details: LogDetails } | null {
    if (error instanceof CancelledError) {
        return null;
    }

    const apiErrorHelper = ApiErrorHelper.fromError(error);
    if (!apiErrorHelper) {
        return { message: error.message || "An unknown error occurred.", details: {} };
    }
    if (apiErrorHelper.isCancelled()) {
        return null;
    }

    const details: Record<string, string | number> = {};
    const statusCode = apiErrorHelper.getStatusCode();
    if (statusCode !== null) {
        details.statusCode = statusCode;
    }
    const service = apiErrorHelper.getService();
    if (service) {
        details.service = service;
    }
    const type = apiErrorHelper.getType();
    if (type) {
        details.type = type;
    }
    return { message: apiErrorHelper.makeUserFacingMessage(), details };
}

// Warnings returned by the back-end with the data, for queries created with `withWarnings()`
function logBackendWarnings(logger: ModuleInstanceLog, label: string, data: unknown, keyDetails: LogDetails): void {
    if (!isObject(data) || !("warnings" in data) || !Array.isArray(data.warnings)) {
        return;
    }
    for (const warning of data.warnings) {
        if (typeof warning === "string") {
            logger.warn(`${label}: ${warning}`, keyDetails);
        }
    }
}
