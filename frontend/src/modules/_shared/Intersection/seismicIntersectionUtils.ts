import { parseHex } from "culori";

import type { SeismicFencePolyline_api } from "@api";
import { type ColorScale, ColorScaleType } from "@lib/utils/ColorScale";

// Sample in palette space so both sides of an asymmetric diverging scale get equal resolution.
const CONTINUOUS_COLOR_INTERVALS = 4096;

export function makeSeismicPixelLookup(colorScale: ColorScale, opacityPercent: number): (value: number) => number {
    const discrete = colorScale.getType() === ColorScaleType.Discrete;
    const steps = colorScale.getNumSteps();
    const discreteColors = discrete ? colorScale.sampleColors(steps) : null;
    const palette = colorScale.getColorPalette();
    const count = discreteColors ? discreteColors.length : CONTINUOUS_COLOR_INTERVALS + 1;
    const rgba = new Uint8ClampedArray(count * 4);
    const alpha = (opacityPercent / 100) * 255;

    for (let i = 0; i < count; i++) {
        const hex = discreteColors ? discreteColors[i] : palette.getInterpolatedColor(i / CONTINUOUS_COLOR_INTERVALS);
        const rgb = parseHex(hex);
        if (!rgb) {
            throw new Error(`Invalid seismic color: ${hex}`);
        }
        rgba.set([rgb.r * 255, rgb.g * 255, rgb.b * 255, alpha], i * 4);
    }

    // Read and write the same four bytes per pixel without assuming a byte order.
    const pixels = new Uint32Array(rgba.buffer);
    return (value) => {
        const normalized = colorScale.getNormalizedValue(value);
        const index = discrete
            ? Math.min(Math.floor(normalized * steps), count - 1)
            : Math.round(normalized * CONTINUOUS_COLOR_INTERVALS);
        return pixels[index];
    };
}

/**
 * Create seismic fence polyline object from polyline XY coordinates.
 *
 * Takes a polyline xy coordinates array, where the x and y coordinates are interleaved,
 * and returns a seismic fence polyline object.
 */
export function createSeismicFencePolylineFromPolylineXy(polylineXy: readonly number[]): SeismicFencePolyline_api {
    const xPoints: number[] = [];
    const yPoints: number[] = [];

    for (let i = 0; i < polylineXy.length; i += 2) {
        xPoints.push(polylineXy[i]);
        yPoints.push(polylineXy[i + 1]);
    }

    return { x_points: xPoints, y_points: yPoints };
}

/**
 * Utility function to convert the 1D array of values from the fence data to a 2D array of values
 * for the seismic slice image.
 *
 * For the bit map image, the values are provided such that a seismic trace is a column in the image,
 * thus the data will be transposed.
 *
 * trace a,b,c and d
 *
 * fenceTracesArray = [a1, a2, a3, b1, b2, b3, c1, c2, c3, d1, d2, d3]
 * numTraces = 4
 * numSamplesPerTrace = 3
 *
 * Image:
 *
 * a1 b1 c1 d1
 * a2 b2 c2 d2
 * a3 b3 c3 d3
 */
export function createSeismicSliceImageDatapointsArrayFromFenceTracesArray(
    fenceTracesArray: Float32Array,
    numTraces: number,
    numSamplesPerTrace: number,
    fillValue = 0,
): number[][] {
    const datapoints: number[][] = [];
    for (let i = 0; i < numSamplesPerTrace; ++i) {
        const row: number[] = [];
        for (let j = 0; j < numTraces; ++j) {
            const index = i + j * numSamplesPerTrace;
            const fenceValue = fenceTracesArray[index];
            const validFenceValue = Number.isNaN(fenceValue) ? fillValue : fenceValue;
            row.push(validFenceValue);
        }
        datapoints.push(row);
    }
    return datapoints;
}

/**
 * Utility to create an array of values for the Y axis of the seismic slice image. I.e. depth values
 * for the seismic depth axis.
 */
export function createSeismicSliceImageYAxisValuesArrayForFence(
    numSamplesPerTrace: number,
    minFenceDepth: number,
    maxFenceDepth: number,
): number[] {
    const yAxisValues: number[] = [];
    for (let i = 0; i < numSamplesPerTrace; ++i) {
        yAxisValues.push(minFenceDepth + ((maxFenceDepth - minFenceDepth) / numSamplesPerTrace) * i);
    }
    return yAxisValues;
}
