import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { describe, expect, it } from "vitest";

import type { AddStatusOptions, StatusWriter } from "@framework/StatusWriter";
import { reportQueryErrors, type QueryResultWithError } from "@modules/_shared/utils/reportErrors";

function makeStatusWriter(): { statusWriter: StatusWriter; keys: (string | undefined)[] } {
    const keys: (string | undefined)[] = [];
    function recordKey(options?: AddStatusOptions) {
        keys.push(options?.key);
    }
    const statusWriter: StatusWriter = {
        addError: (_message, options) => recordKey(options),
        addWarning: (_message, options) => recordKey(options),
        flagActionRequired: (_message, options) => recordKey(options),
        flagDashboardSettingUnavailable: (_label, _message, options) => recordKey(options),
        addRetryableError: (_message, _retry, options) => recordKey(options),
        set: () => {},
        clear: () => {},
        setLoading: () => {},
    };
    return { statusWriter, keys };
}

function makeFailedPostQuery(body: string): QueryResultWithError {
    const config = {
        method: "post",
        url: "/api/grid3d/get_polyline_intersection",
        data: body,
        headers: new AxiosHeaders(),
    } as InternalAxiosRequestConfig;
    const error = new AxiosError("Service unavailable", "ERR_BAD_RESPONSE", config, null, {
        status: 503,
        statusText: "",
        data: null,
        headers: {},
        config,
    });
    return { error, errorUpdateCount: 1, isEnabled: true, refetch: () => {} };
}

describe("reportQueryErrors", () => {
    it("keeps failures of requests to the same endpoint apart by their body, and shares the key of equal requests", () => {
        const { statusWriter, keys } = makeStatusWriter();

        reportQueryErrors(statusWriter, [
            makeFailedPostQuery('{"polyline":[1,2]}'),
            makeFailedPostQuery('{"polyline":[3,4]}'),
            makeFailedPostQuery('{"polyline":[1,2]}'),
        ]);

        expect(keys).toHaveLength(3);
        expect(keys[0]).not.toEqual(keys[1]);
        expect(keys[0]).toEqual(keys[2]);
    });

    it("makes each failure of a query with a non-API error a new status", () => {
        const { statusWriter, keys } = makeStatusWriter();
        const error = new TypeError("Failed to parse response");

        reportQueryErrors(statusWriter, [
            { error, errorUpdateCount: 1, isEnabled: true, refetch: () => {} },
            { error, errorUpdateCount: 2, isEnabled: true, refetch: () => {} },
        ]);

        expect(keys).toHaveLength(2);
        expect(keys[0]).not.toEqual(keys[1]);
    });

    it("keeps non-API failures of different queries apart, and shares the key of observers of the same query", () => {
        const { statusWriter, keys } = makeStatusWriter();
        const sharedError = new TypeError("Failed to parse response");
        const otherQueryError = new TypeError("Failed to parse response");

        reportQueryErrors(statusWriter, [
            { error: sharedError, errorUpdateCount: 1, isEnabled: true, refetch: () => {} },
            { error: sharedError, errorUpdateCount: 1, isEnabled: true, refetch: () => {} },
            { error: otherQueryError, errorUpdateCount: 1, isEnabled: true, refetch: () => {} },
        ]);

        expect(keys).toHaveLength(3);
        expect(keys[0]).toEqual(keys[1]);
        expect(keys[0]).not.toEqual(keys[2]);
    });
});
