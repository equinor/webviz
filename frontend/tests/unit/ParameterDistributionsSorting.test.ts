import { describe, expect, it } from "vitest";

import { ParameterIdent } from "@framework/EnsembleParameters";
import type { EnsembleSetParameterArray } from "@modules/ParameterDistributions/view/utils/ensembleSetParameterArray";
import {
    calculateEntropyReduction,
    calculateKLDivergence,
} from "@modules/ParameterDistributions/view/utils/parameterSorting";

function makeLogUniformSamples(min: number, max: number, count: number): number[] {
    const logMin = Math.log10(min);
    const logMax = Math.log10(max);
    return Array.from({ length: count }, (_, i) => Math.pow(10, logMin + ((i + 0.5) / count) * (logMax - logMin)));
}

function makeParameterData(
    priorValues: number[],
    posteriorValues: number[],
    isLogarithmic: boolean,
): EnsembleSetParameterArray {
    return {
        parameterIdent: new ParameterIdent("PERM_MULT", null),
        isLogarithmic,
        ensembleParameterRealizationAndValues: [
            { ensembleDisplayName: "prior", ensembleColor: "#000", realizations: [], values: priorValues },
            { ensembleDisplayName: "posterior", ensembleColor: "#fff", realizations: [], values: posteriorValues },
        ],
    };
}

describe("prior/posterior sorting metrics for logarithmic parameters", () => {
    // Log-uniform prior over four decades; two posteriors that each keep a contiguous sub-range of decades.
    const prior = makeLogUniformSamples(1e-2, 1e2, 100);
    const posteriorLowTwoDecades = makeLogUniformSamples(1e-2, 1, 100);
    const posteriorHighOneDecade = makeLogUniformSamples(10, 100, 100);

    it("ranks the narrower posterior higher regardless of where it sits in the range", () => {
        const low = makeParameterData(prior, posteriorLowTwoDecades, true);
        const high = makeParameterData(prior, posteriorHighOneDecade, true);

        const entropyLow = calculateEntropyReduction(low);
        const entropyHigh = calculateEntropyReduction(high);
        expect(entropyLow).toBeGreaterThan(0);
        expect(entropyHigh).toBeGreaterThan(entropyLow);
        expect(entropyHigh).toBeLessThan(100);

        const klLow = calculateKLDivergence(low);
        const klHigh = calculateKLDivergence(high);
        // Halving the log-range gains ~1 bit, keeping a quarter of it gains ~2 bits
        expect(klLow).toBeCloseTo(1, 0);
        expect(klHigh).toBeCloseTo(2, 0);
        expect(klHigh).toBeGreaterThan(klLow);
    });

    it("would misrank the same posteriors with linear bins", () => {
        const low = makeParameterData(prior, posteriorLowTwoDecades, false);
        const high = makeParameterData(prior, posteriorHighOneDecade, false);

        expect(calculateEntropyReduction(low)).toBe(100);
        expect(calculateEntropyReduction(high)).toBeLessThan(0);
    });
});
