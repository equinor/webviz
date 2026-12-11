import { computeQuantile } from "./statistics";

/**
 * Utilities for describing distributions of logarithmically distributed values. Plotly bins histograms and
 * estimates violin densities in linear space even when the axis is logarithmic, which visually distorts
 * log-distributed parameters. These helpers work in log10 space instead; the results are expressed in linear
 * units so they can be drawn directly on a logarithmic axis.
 */

const EPSILON_MULTIPLIER = 1e-6;
const MIN_EPSILON = 1e-10;

function minMax(values: number[]): [number, number] {
    let min = Infinity;
    let max = -Infinity;
    for (const value of values) {
        if (value < min) min = value;
        if (value > max) max = value;
    }
    return [min, max];
}

export function toFiniteLog10Values(values: number[]): number[] {
    const result: number[] = [];
    for (const value of values) {
        if (Number.isFinite(value) && value > 0) {
            result.push(Math.log10(value));
        }
    }
    return result;
}

/**
 * Computes `numBins + 1` equally spaced bin edges in log10 space covering all finite positive values.
 * The last edge is nudged slightly above the maximum so that the maximum value falls inside the last bin.
 * Returns null when there are no finite positive values.
 */
export function makeLog10BinEdges(values: number[], numBins: number): number[] | null {
    const logValues = toFiniteLog10Values(values);
    if (logValues.length === 0 || numBins < 1) {
        return null;
    }

    const [logMin, logMax] = minMax(logValues);
    const range = logMax - logMin;
    const epsilon = Math.max((range / numBins) * EPSILON_MULTIPLIER, MIN_EPSILON);
    const binSize = (range + epsilon) / numBins;

    const edges: number[] = [];
    for (let i = 0; i <= numBins; i++) {
        edges.push(logMin + i * binSize);
    }
    return edges;
}

/**
 * Counts how many of the values fall into each log10 bin described by `edgesLog10` (half-open intervals
 * [edge_i, edge_i+1)). Non-finite and non-positive values are ignored. Values outside the edges are not counted.
 */
export function countValuesInLog10Bins(values: number[], edgesLog10: number[]): number[] {
    const numBins = edgesLog10.length - 1;
    const counts = new Array<number>(Math.max(numBins, 0)).fill(0);
    if (numBins < 1) {
        return counts;
    }

    const logMin = edgesLog10[0];
    const binSize = (edgesLog10[numBins] - logMin) / numBins;
    for (const logValue of toFiniteLog10Values(values)) {
        const binIndex = Math.floor((logValue - logMin) / binSize);
        if (binIndex >= 0 && binIndex < numBins) {
            counts[binIndex]++;
        }
    }
    return counts;
}

export type LogSpaceKernelDensity = {
    /** Sample positions in log10 space, from the minimum to the maximum value. */
    gridLog10: number[];
    /** Estimated density of log10(value) at each grid position. */
    density: number[];
    /** log10 of the geometric mean of the values. */
    meanLog10: number;
    densityAtMean: number;
};

function silvermanBandwidth(numValues: number, sampleStdDev: number, interquartileRange: number): number {
    const spread = Math.min(sampleStdDev, interquartileRange / 1.349);
    return 1.059 * spread * Math.pow(numValues, -0.2);
}

/**
 * Gaussian kernel density estimate of log10(value), following the same bandwidth (Silverman's rule of thumb,
 * floored at 1 % of the span), hard span and sampling step conventions as Plotly's violin trace.
 * Returns null when there are no finite positive values, or when all values are identical.
 */
export function computeLogSpaceKernelDensity(values: number[]): LogSpaceKernelDensity | null {
    const logValues = toFiniteLog10Values(values);
    const numValues = logValues.length;
    if (numValues === 0) {
        return null;
    }

    const [logMin, logMax] = minMax(logValues);
    const span = logMax - logMin;
    if (span === 0) {
        return null;
    }

    const meanLog10 = logValues.reduce((sum, value) => sum + value, 0) / numValues;
    const sampleStdDev = Math.sqrt(
        logValues.reduce((sum, value) => sum + (value - meanLog10) ** 2, 0) / (numValues - 1),
    );
    const interquartileRange = computeQuantile(logValues, 0.75) - computeQuantile(logValues, 0.25);
    const bandwidth = Math.max(silvermanBandwidth(numValues, sampleStdDev, interquartileRange), span / 100);

    const normalization = numValues * bandwidth * Math.sqrt(2 * Math.PI);
    function evaluate(t: number): number {
        let sum = 0;
        for (const logValue of logValues) {
            const u = (t - logValue) / bandwidth;
            sum += Math.exp(-0.5 * u * u);
        }
        return sum / normalization;
    }

    const numIntervals = Math.ceil(span / (bandwidth / 3));
    const step = span / numIntervals;
    const gridLog10: number[] = [];
    const density: number[] = [];
    for (let i = 0; i <= numIntervals; i++) {
        const t = logMin + i * step;
        gridLog10.push(t);
        density.push(evaluate(t));
    }

    return { gridLog10, density, meanLog10, densityAtMean: evaluate(meanLog10) };
}
