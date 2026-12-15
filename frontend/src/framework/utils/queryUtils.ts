import { hashKey, type QueryKey, type QueryMeta, type QueryObserverResult } from "@tanstack/query-core";

import { EnsembleFingerprintStore } from "@framework/EnsembleFingerprintStore";
import type { LogDetails } from "@framework/ModuleInstanceLog";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { calcFnv1aHash } from "@lib/utils/hashUtils";

declare module "@tanstack/query-core" {
    interface Register {
        // `label` names the query in the module log, e.g. "realization data of FOPT for Ens A"
        queryMeta: Record<string, unknown> & { label?: string };
    }
}

export function makeCacheBustingQueryParam(...ensembleIdents: (RegularEnsembleIdent | null)[]): {
    _cacheBust?: string;
} {
    // If no ensembles are provided, return an empty object
    if (ensembleIdents.length === 0) {
        throw new Error("makeCacheBustingQueryParam requires at least one ensemble ident");
    }

    // Get the ensemble fingerprints from the EnsembleFingerprintsStore
    const ensembleFingerprints: string[] = [];
    for (const ident of ensembleIdents) {
        if (!ident) {
            return {
                _cacheBust: "INVALID_CACHE_BUSTING_PARAM_NO_ENSEMBLE",
            };
        }
        const fingerprint = EnsembleFingerprintStore.getFingerprintFromEnsembleIdentString(ident.toString());
        if (!fingerprint) {
            // Why are we failing hard here? Hitting a cache miss is not a big issue, but hitting cached data that
            // we actually don't want to hit is a big issue. By throwing an error here, we ensure that we never
            // serve cached data for an ensemble that has no known fingerprint, which might be wrong data.
            throw new Error(`Missing fingerprint for ensemble ident: ${ident}`);
        }
        ensembleFingerprints.push(fingerprint);
    }

    // Make concatenated 64bit hash of all fingerprints
    ensembleFingerprints.sort();
    const hash = calcFnv1aHash(ensembleFingerprints.join(""));

    // Return the fingerprint query param
    return { _cacheBust: hash };
}

/**
 * Whether a query's data is still to come: it is fetching, or its request is paused while offline. Paused queries
 * aren't fetching and have no data or error, so `isFetching` alone treats them as done.
 */
export function isQueryLoading(query: { fetchStatus: "fetching" | "paused" | "idle" }): boolean {
    return query.fetchStatus !== "idle";
}

/**
 * A query result that knows which query it belongs to. Query results don't carry their key, so the framework's
 * `atomWithQuery`/`atomWithQueries` add it, and `useQuery` callers can add it with `makeKeyedQueryResult`.
 */
export type KeyedQueryResult<TData = unknown, TError = Error> = QueryObserverResult<TData, TError> & {
    queryKey: QueryKey;
    /** The key as a string, as TanStack identifies the query */
    queryHash: string;
    /** `meta.label` of the query, or a name made from its key */
    label: string;
};

type QueryIdentityOptions = { queryKey: QueryKey; meta?: QueryMeta };

const keyedQueryResults = new WeakMap<object, KeyedQueryResult<any, any>>();

/**
 * Adds the key and label of the query to its result. The keyed result is reused while the result, query hash and
 * label are unchanged, so it is as reference-stable as the result itself.
 */
export function makeKeyedQueryResult<TData, TError>(
    result: QueryObserverResult<TData, TError>,
    options: QueryIdentityOptions,
): KeyedQueryResult<TData, TError> {
    const label = options.meta?.label ?? makeQueryLabelFromKey(options.queryKey);
    const queryHash = hashKey(options.queryKey);
    const cachedKeyedResult = keyedQueryResults.get(result);
    if (cachedKeyedResult && cachedKeyedResult.label === label && cachedKeyedResult.queryHash === queryHash) {
        return cachedKeyedResult;
    }

    const keyedResult: KeyedQueryResult<TData, TError> = {
        ...result,
        queryKey: options.queryKey,
        queryHash,
        label,
    };
    keyedQueryResults.set(result, keyedResult);
    return keyedResult;
}

/**
 * Names a query without a label after the endpoint of its generated key, e.g. `getRealizationsVectorData` →
 * "realizations vector data". Other keys are named "query".
 */
export function makeQueryLabelFromKey(queryKey: QueryKey): string {
    const endpoint = getGeneratedKeyParams(queryKey)?._id;
    if (typeof endpoint !== "string") {
        return "query";
    }

    const name = endpoint.replace(/^(postGet|get)(?=[A-Z])/, "");
    const words = name.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+/g) ?? [name];
    return words.map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase())).join(" ");
}

/**
 * Describes the request of a query from its key, as log details: the endpoint, the request's path and query
 * parameters, and the size of its body. Parameters starting with "_" (e.g. cache busting) and the key's technical
 * parts (base URL, headers) are left out. Other keys are shown as a whole.
 */
export function makeQueryKeyDetails(queryKey: QueryKey): LogDetails {
    const keyParams = getGeneratedKeyParams(queryKey);
    if (!keyParams) {
        return { key: JSON.stringify(queryKey) };
    }

    const details: Record<string, string | number> = {};
    if (typeof keyParams._id === "string") {
        details.endpoint = keyParams._id;
    }
    for (const params of [keyParams.path, keyParams.query]) {
        if (!params || typeof params !== "object") {
            continue;
        }
        for (const [name, value] of Object.entries(params)) {
            if (name.startsWith("_") || value === undefined || value === null) {
                continue;
            }
            details[name] = formatKeyParamValue(value);
        }
    }
    if (keyParams.body !== undefined) {
        details.body = formatSize(JSON.stringify(keyParams.body).length);
    }
    return details;
}

function formatSize(numCharacters: number): string {
    return numCharacters < 1000 ? `${numCharacters} B` : `${(numCharacters / 1000).toFixed(1)} kB`;
}

function getGeneratedKeyParams(queryKey: QueryKey): Record<string, unknown> | null {
    const firstPart = queryKey[0];
    if (!firstPart || typeof firstPart !== "object" || !("_id" in firstPart)) {
        return null;
    }
    return firstPart as Record<string, unknown>;
}

function formatKeyParamValue(value: unknown): string | number {
    if (typeof value === "number" || typeof value === "string") {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map(String).join(", ");
    }
    if (typeof value === "object") {
        return JSON.stringify(value);
    }
    return String(value);
}
