import { sortBy } from "lodash-es";

import { countValuesInLog10Bins, makeLog10BinEdges } from "@modules/_shared/utils/math/logSpaceDistributions";

import { usesLogarithmicScale, type EnsembleSetParameterArray } from "./ensembleSetParameterArray";

export function sortParametersAlphabetically(
    parameterDataArray: EnsembleSetParameterArray[],
): EnsembleSetParameterArray[] {
    return parameterDataArray.slice().sort((a, b) => a.parameterIdent.name.localeCompare(b.parameterIdent.name));
}
export enum ParameterSortMethod {
    ALPHABETICAL = "alphabetical",
    ENTROPY = "entropy",
    KL_DIVERGENCE = "kl",
}
export function sortPriorPosteriorParameters(
    parameterDataArray: EnsembleSetParameterArray[],
    sortMethod: ParameterSortMethod,
): EnsembleSetParameterArray[] {
    if (parameterDataArray.length === 0) {
        return parameterDataArray;
    }
    if (sortMethod === ParameterSortMethod.ALPHABETICAL) {
        return sortParametersAlphabetically(parameterDataArray);
    }

    const metricFunctions = {
        [ParameterSortMethod.ENTROPY]: calculateEntropyReduction,
        [ParameterSortMethod.KL_DIVERGENCE]: calculateKLDivergence,
    };

    const metricFunction = metricFunctions[sortMethod];

    // sortBy sorts in ascending order, so we reverse to get highest scores first
    return sortBy(parameterDataArray, metricFunction).reverse();
}

type PriorPosteriorBinCounts = {
    priorCounts: number[];
    posteriorCounts: number[];
};

/**
 * Bins the prior and posterior values of a parameter into a shared set of equal-width bins. Logarithmic parameters
 * are binned in log10 space, since linear bins would lump most of a log-distributed sample into the lowest bins and
 * make the metrics depend on where in the range the posterior ends up rather than on how much it narrowed.
 * Returns null when the parameter does not have exactly a prior and a posterior, or when all values are identical.
 */
function makePriorPosteriorBinCounts(parameterData: EnsembleSetParameterArray): PriorPosteriorBinCounts | null {
    if (parameterData.ensembleParameterRealizationAndValues.length !== 2) {
        return null;
    }

    const [prior, posterior] = parameterData.ensembleParameterRealizationAndValues;
    const numBins = Math.min(Math.ceil(Math.sqrt(prior.values.length)), 50);
    const allValues = [...prior.values, ...posterior.values];

    if (usesLogarithmicScale(parameterData)) {
        const edgesLog10 = makeLog10BinEdges(allValues, numBins);
        if (!edgesLog10 || edgesLog10[numBins] - edgesLog10[0] <= 0) {
            return null;
        }
        return {
            priorCounts: countValuesInLog10Bins(prior.values, edgesLog10),
            posteriorCounts: countValuesInLog10Bins(posterior.values, edgesLog10),
        };
    }

    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const binWidth = (max - min) / numBins;
    if (binWidth === 0) {
        return null;
    }

    return {
        priorCounts: countValuesInLinearBins(prior.values, min, numBins, binWidth),
        posteriorCounts: countValuesInLinearBins(posterior.values, min, numBins, binWidth),
    };
}

function countValuesInLinearBins(values: number[], min: number, numBins: number, binWidth: number): number[] {
    const counts = new Array<number>(numBins).fill(0);
    for (const value of values) {
        const binIndex = Math.min(Math.floor((value - min) / binWidth), numBins - 1);
        counts[binIndex]++;
    }
    return counts;
}

export function calculateEntropyReduction(parameterData: EnsembleSetParameterArray): number {
    const binCounts = makePriorPosteriorBinCounts(parameterData);
    if (!binCounts) {
        return 0;
    }

    const priorEntropy = calculateEntropyFromCounts(binCounts.priorCounts);
    const posteriorEntropy = calculateEntropyFromCounts(binCounts.posteriorCounts);

    if (priorEntropy === 0) return 0;

    return ((priorEntropy - posteriorEntropy) / priorEntropy) * 100;
}

function calculateEntropyFromCounts(counts: number[]): number {
    const n = counts.reduce((sum, count) => sum + count, 0);
    if (n === 0) return 0;

    let entropy = 0;
    for (const count of counts) {
        if (count > 0) {
            const p = count / n;
            entropy -= p * Math.log2(p);
        }
    }

    return entropy;
}

export function calculateKLDivergence(parameterData: EnsembleSetParameterArray): number {
    const binCounts = makePriorPosteriorBinCounts(parameterData);
    if (!binCounts) {
        return 0;
    }

    const { priorCounts, posteriorCounts } = binCounts;
    const numPrior = priorCounts.reduce((sum, count) => sum + count, 0);
    const numPosterior = posteriorCounts.reduce((sum, count) => sum + count, 0);
    if (numPrior === 0 || numPosterior === 0) {
        return 0;
    }

    // Convert to probabilities
    const priorProbs = priorCounts.map((count) => count / numPrior);
    const posteriorProbs = posteriorCounts.map((count) => count / numPosterior);

    // Calculate KL divergence: sum of posterior(i) * log(posterior(i) / prior(i))
    let kl = 0;
    for (let i = 0; i < priorProbs.length; i++) {
        if (posteriorProbs[i] > 0 && priorProbs[i] > 0) {
            kl += posteriorProbs[i] * Math.log2(posteriorProbs[i] / priorProbs[i]);
        }
    }

    return kl;
}
