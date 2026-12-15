import { hashKey, QueryClient, QueryObserver } from "@tanstack/query-core";
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { createStore } from "jotai";
import { describe, expect, it } from "vitest";

import type { LogDetails, ModuleInstanceLog } from "@framework/ModuleInstanceLog";
import { atomWithQueries } from "@framework/utils/atomUtils";
import { logQueryChanges, type QueryLogMemory } from "@framework/utils/queryLogging";
import {
    makeKeyedQueryResult,
    makeQueryKeyDetails,
    makeQueryLabelFromKey,
    type KeyedQueryResult,
} from "@framework/utils/queryUtils";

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

function makeQuery(label: string, state: Partial<KeyedQueryResult<any, any>>): KeyedQueryResult<any, any> {
    return {
        queryKey: [label],
        queryHash: label,
        label,
        isEnabled: true,
        fetchStatus: "idle",
        data: undefined,
        isPlaceholderData: false,
        dataUpdatedAt: 0,
        error: null,
        errorUpdateCount: 0,
        errorUpdatedAt: 0,
        ...state,
    } as KeyedQueryResult<any, any>;
}

function makeServiceUnavailableError(): AxiosError {
    const config = { url: "/api/vector", headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    return new AxiosError("Service unavailable", "ERR_BAD_RESPONSE", config, null, {
        status: 503,
        statusText: "",
        data: null,
        headers: {},
        config,
    });
}

describe("logQueryChanges", () => {
    it("logs loading, then the loaded data with an approximate duration and its back-end warnings", () => {
        const { logger, entries } = makeLogger();

        let memories: Map<string, QueryLogMemory> = logQueryChanges(
            logger,
            [makeQuery("FOPT", { fetchStatus: "fetching" })],
            new Map(),
            1000,
        );
        memories = logQueryChanges(
            logger,
            [makeQuery("FOPT", { data: { value: 1, warnings: ["Realization 3 missing"] }, dataUpdatedAt: 3100 })],
            memories,
            3200,
        );
        logQueryChanges(logger, [makeQuery("FOPT", { data: { value: 1 }, dataUpdatedAt: 3100 })], memories, 3300);

        expect(entries.map((entry) => [entry.severity, entry.message, entry.details?.duration])).toEqual([
            ["debug", "Loading FOPT", undefined],
            ["info", "Loaded FOPT", "~2.1 s"],
            ["warn", "FOPT: Realization 3 missing", undefined],
        ]);
    });

    it("logs data that is there when a query is first seen as shown from the cache", () => {
        const { logger, entries } = makeLogger();

        logQueryChanges(logger, [makeQuery("FOPT", { data: { value: 1 }, dataUpdatedAt: 500 })], new Map(), 1000);

        expect(entries.map((entry) => entry.message)).toEqual(["Showing FOPT from cache"]);
    });

    it("logs a failure with its error details", () => {
        const { logger, entries } = makeLogger();

        logQueryChanges(
            logger,
            [makeQuery("FOPT", { error: makeServiceUnavailableError(), errorUpdateCount: 1, errorUpdatedAt: 900 })],
            new Map(),
            1000,
        );

        expect(entries).toHaveLength(1);
        expect(entries[0].severity).toBe("error");
        expect(entries[0].message).toMatch(/^Failed to load FOPT: /);
        expect(entries[0].details).toMatchObject({ statusCode: 503 });
    });

    it("logs a query that leaves the list while loading, and nothing for queries that only move in the list", () => {
        const { logger, entries } = makeLogger();
        const loadedA = makeQuery("A", { data: 1, dataUpdatedAt: 100 });
        const loadedB = makeQuery("B", { data: 2, dataUpdatedAt: 200 });
        const loadingC = makeQuery("C", { fetchStatus: "fetching" });

        let memories = logQueryChanges(logger, [loadedA, loadedB, loadingC], new Map(), 1000);
        entries.length = 0;
        memories = logQueryChanges(logger, [loadedB, loadedA], memories, 2000);

        expect(entries.map((entry) => [entry.severity, entry.message])).toEqual([["debug", "Stopped following C"]]);
        expect(Array.from(memories.keys())).toEqual(["B", "A"]);
    });
});

describe("query labels and details from keys", () => {
    const generatedKey = [
        {
            _id: "postGetPolylineIntersection",
            baseURL: "/api",
            headers: { "Webviz-Allow-Warnings": "true" },
            query: { vector_name: "FOPT", node_type_set: ["prod", "inj"], _cacheBust: "abc" },
            body: { polyline: [1, 2, 3] },
        },
    ];

    it("names a query after the endpoint of its generated key, or 'query' otherwise", () => {
        expect(makeQueryLabelFromKey(generatedKey)).toBe("polyline intersection");
        expect(makeQueryLabelFromKey([{ _id: "getRealizationsVectorData" }])).toBe("realizations vector data");
        expect(makeQueryLabelFromKey(["userAvatar", "jane"])).toBe("query");
    });

    it("describes the request of a generated key, without its technical parts", () => {
        expect(makeQueryKeyDetails(generatedKey)).toEqual({
            endpoint: "postGetPolylineIntersection",
            vector_name: "FOPT",
            node_type_set: "prod, inj",
            body: "20 B",
        });
        expect(makeQueryKeyDetails(["userAvatar", "jane"])).toEqual({ key: '["userAvatar","jane"]' });
    });
});

describe("makeKeyedQueryResult", () => {
    it("updates the key and hash when the query changes, while reusing equivalent identities", () => {
        const observer = new QueryObserver(new QueryClient(), { queryKey: ["A"], enabled: false });
        const result = observer.getCurrentResult();
        const a = makeKeyedQueryResult(result, { queryKey: ["A"], meta: { label: "same" } });
        const b = makeKeyedQueryResult(result, { queryKey: ["B"], meta: { label: "same" } });

        expect(b).not.toBe(a);
        expect(b.queryKey).toEqual(["B"]);
        expect(b.queryHash).toBe(hashKey(["B"]));
        expect(makeKeyedQueryResult(result, { queryKey: ["B"], meta: { label: "same" } })).toBe(b);
    });

    it("updates the identity when different keys share a fallback label", () => {
        const observer = new QueryObserver(new QueryClient(), { queryKey: ["A"], enabled: false });
        const result = observer.getCurrentResult();
        const a = makeKeyedQueryResult(result, { queryKey: ["A"] });
        const b = makeKeyedQueryResult(result, { queryKey: ["B"] });

        expect(a.label).toBe("query");
        expect(b.label).toBe("query");
        expect(b.queryKey).toEqual(["B"]);
        expect(b.queryHash).toBe(hashKey(["B"]));
    });
});

describe("atomWithQueries", () => {
    it("adds the key and label of each query to its result", () => {
        const queryClient = new QueryClient();
        const queriesAtom = atomWithQueries(
            () => ({
                queries: [
                    () => ({
                        queryKey: [{ _id: "getVectorList", query: { ensemble_name: "iter-0" } }],
                        queryFn: () => [],
                        meta: { label: "vector list for Ens A" },
                        enabled: false,
                    }),
                    () => ({ queryKey: [{ _id: "getVectorList" }], queryFn: () => [], enabled: false }),
                ],
            }),
            () => queryClient,
        );

        const [labelled, unlabelled] = createStore().get(queriesAtom);

        expect(labelled).toMatchObject({
            queryKey: [{ _id: "getVectorList", query: { ensemble_name: "iter-0" } }],
            label: "vector list for Ens A",
        });
        expect(labelled.queryHash).toEqual(expect.any(String));
        expect(unlabelled.label).toBe("vector list");
    });
});
