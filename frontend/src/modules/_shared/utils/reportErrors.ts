import { CancelledError } from "@tanstack/react-query";

import type { AddStatusOptions, StatusWriter } from "@framework/StatusWriter";
import { ApiErrorHelper } from "@framework/utils/ApiErrorHelper";
import { calcFnv1aHash } from "@lib/utils/hashUtils";

/**
 * The parts of a query result needed to report its error, e.g. a `UseQueryResult` or `QueryObserverResult`.
 */
export type QueryResultWithError = {
    error: Error | null;
    errorUpdateCount: number;
    isEnabled: boolean;
    refetch: () => unknown;
};

/**
 * Reports errors from enabled queries, with retryable errors using the query's `refetch`.
 * Each failure of a query is a new status, so e.g. a failed retry is announced again. Failures of different requests
 * stay separate statuses, even with the same endpoint and status code; observers of the same query share one.
 */
export function reportQueryErrors(statusWriter: StatusWriter, queryResults: readonly QueryResultWithError[]): void {
    for (const queryResult of queryResults) {
        if (!queryResult.isEnabled || !queryResult.error) {
            continue;
        }

        reportError(
            statusWriter,
            queryResult.error,
            makeRefetchRetry(queryResult),
            `failure-${queryResult.errorUpdateCount}`,
        );
    }
}

/**
 * Reports errors that are not attached to a query result, e.g. the errors of combined queries.
 * Without `retry`, retryable errors have no retry action.
 */
export function reportApiErrors(statusWriter: StatusWriter, errors: readonly Error[], retry?: () => void): void {
    for (const error of errors) {
        reportError(statusWriter, error, retry, undefined);
    }
}

function makeRefetchRetry(queryResult: QueryResultWithError): () => void {
    return function retryQuery() {
        queryResult.refetch();
    };
}

function reportError(
    statusWriter: StatusWriter,
    error: Error,
    retry: (() => void) | undefined,
    key: string | undefined,
): void {
    if (error instanceof CancelledError) {
        return;
    }

    const apiErrorHelper = ApiErrorHelper.fromError(error);
    if (!apiErrorHelper) {
        statusWriter.addError(error.message || "An unknown error occurred.", {
            key: key === undefined ? undefined : `${makeErrorObjectKey(error)} ${key}`,
        });
        return;
    }

    if (apiErrorHelper.isCancelled()) {
        return;
    }

    const message = apiErrorHelper.makeUserFacingMessage();
    const options: AddStatusOptions = {
        key: key === undefined ? undefined : `${makeRequestKey(apiErrorHelper)} ${key}`,
        additionalInfo: makeApiErrorDetails(apiErrorHelper),
    };

    if (apiErrorHelper.isRetryable()) {
        statusWriter.addRetryableError(message, retry, options);
        return;
    }

    statusWriter.addError(message, options);
}

// Request configs are kept while their error is, so a large body (e.g. a polyline) is hashed once per failure
const requestBodyHashes = new WeakMap<object, string>();

// Observers of a query share its error object, and each failure creates a new one
const errorObjectNumbers = new WeakMap<Error, number>();
let nextErrorObjectNumber = 0;

/**
 * Tells failures of different queries apart when there is no request to identify them, e.g. a plain `Error` thrown
 * by a query function.
 */
function makeErrorObjectKey(error: Error): string {
    let errorObjectNumber = errorObjectNumbers.get(error);
    if (errorObjectNumber === undefined) {
        errorObjectNumber = nextErrorObjectNumber++;
        errorObjectNumbers.set(error, errorObjectNumber);
    }
    return `error-${errorObjectNumber}`;
}

/**
 * Tells requests apart beyond their endpoint detail. The endpoint already contains the query string, so this only
 * matters for requests with a body, e.g. POST requests to the same endpoint for different polylines.
 */
function makeRequestKey(apiErrorHelper: ApiErrorHelper): string {
    const requestConfig = apiErrorHelper.getRequestConfig();
    const method = requestConfig?.method?.toUpperCase() ?? "UNKNOWN";
    const body: unknown = requestConfig?.data;
    if (!requestConfig || typeof body !== "string" || body.length === 0) {
        return method;
    }

    let bodyHash = requestBodyHashes.get(requestConfig);
    if (bodyHash === undefined) {
        bodyHash = calcFnv1aHash(body);
        requestBodyHashes.set(requestConfig, bodyHash);
    }
    return `${method} ${bodyHash}`;
}

/**
 * Details of an API error, as shown with its status and its log entry: endpoint, status code, service and type.
 */
export function makeApiErrorDetails(apiErrorHelper: ApiErrorHelper): Record<string, string | number> {
    const additionalInfo: Record<string, string | number> = {
        endpoint: apiErrorHelper.getEndPoint(),
    };

    const statusCode = apiErrorHelper.getStatusCode();
    if (statusCode !== null) {
        additionalInfo.statusCode = statusCode;
    }

    const service = apiErrorHelper.getService();
    if (service) {
        additionalInfo.service = service;
    }

    const type = apiErrorHelper.getType();
    if (type) {
        additionalInfo.type = type;
    }

    return additionalInfo;
}
