import { describe, expect, it } from "vitest";

import {
    computeLogSpaceKernelDensity,
    countValuesInLog10Bins,
    makeLog10BinEdges,
} from "@modules/_shared/utils/math/logSpaceDistributions";

function makeLogUniformSamples(min: number, max: number, count: number): number[] {
    const logMin = Math.log10(min);
    const logMax = Math.log10(max);
    return Array.from({ length: count }, (_, i) => Math.pow(10, logMin + ((i + 0.5) / count) * (logMax - logMin)));
}

describe("makeLog10BinEdges", () => {
    it("spaces the edges evenly in log10 space and keeps the maximum value inside the last bin", () => {
        const edges = makeLog10BinEdges([0.01, 0.1, 1, 10, 100], 4);
        expect(edges).not.toBeNull();
        expect(edges).toHaveLength(5);
        expect(edges![0]).toBe(-2);
        for (let i = 1; i < 4; i++) {
            expect(edges![i]).toBeCloseTo(-2 + i, 5);
        }
        expect(edges![4]).toBeGreaterThan(2);
        expect(edges![4]).toBeCloseTo(2, 5);
    });

    it("ignores non-positive and non-finite values and returns null when nothing is left", () => {
        expect(makeLog10BinEdges([0, -1, NaN, Infinity], 5)).toBeNull();
        expect(makeLog10BinEdges([], 5)).toBeNull();

        const edges = makeLog10BinEdges([0, -5, NaN, 1, 1000], 3);
        expect(edges![0]).toBe(0);
        expect(edges![3]).toBeCloseTo(3, 5);
    });
});

describe("countValuesInLog10Bins", () => {
    it("places every value in exactly one bin, with uniform counts for log-uniform samples", () => {
        const values = makeLogUniformSamples(1e-3, 1e3, 600);
        const edges = makeLog10BinEdges(values, 6)!;

        const counts = countValuesInLog10Bins(values, edges);

        expect(counts).toHaveLength(6);
        expect(counts.reduce((sum, count) => sum + count, 0)).toBe(600);
        for (const count of counts) {
            expect(count).toBe(100);
        }
    });

    it("counts the maximum value in the last bin and skips invalid values", () => {
        const values = [1, 10, 100];
        const edges = makeLog10BinEdges(values, 2)!;

        expect(countValuesInLog10Bins([...values, 0, -3, NaN], edges)).toEqual([1, 2]);
    });
});

describe("computeLogSpaceKernelDensity", () => {
    it("returns null for degenerate input", () => {
        expect(computeLogSpaceKernelDensity([])).toBeNull();
        expect(computeLogSpaceKernelDensity([0, -1])).toBeNull();
        expect(computeLogSpaceKernelDensity([5, 5, 5])).toBeNull();
    });

    it("estimates an approximately flat density for log-uniform samples", () => {
        const values = makeLogUniformSamples(1e-2, 1e2, 400);

        const kde = computeLogSpaceKernelDensity(values)!;

        expect(kde.gridLog10[0]).toBeCloseTo(Math.log10(values[0]), 10);
        expect(kde.gridLog10[kde.gridLog10.length - 1]).toBeCloseTo(Math.log10(values[values.length - 1]), 10);
        expect(kde.meanLog10).toBeCloseTo(0, 10);

        // Away from the edges, a log-uniform sample over 4 decades should have density ~0.25 per decade.
        const interior = kde.gridLog10
            .map((t, i) => ({ t, d: kde.density[i] }))
            .filter(({ t }) => t > -1.5 && t < 1.5);
        expect(interior.length).toBeGreaterThan(0);
        for (const { d } of interior) {
            expect(d).toBeGreaterThan(0.22);
            expect(d).toBeLessThan(0.28);
        }
        expect(kde.densityAtMean).toBeGreaterThan(0.22);
        expect(kde.densityAtMean).toBeLessThan(0.28);
    });

    it("peaks near the geometric mean for samples that are symmetric in log space", () => {
        const values = [0.1, 0.3, 0.5, 1, 1, 1, 2, 3.3, 10];

        const kde = computeLogSpaceKernelDensity(values)!;

        const peakIndex = kde.density.indexOf(Math.max(...kde.density));
        expect(kde.meanLog10).toBeCloseTo(0, 1);
        expect(kde.gridLog10[peakIndex]).toBeCloseTo(0, 1);
    });
});
