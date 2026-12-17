import type { Rgb } from "culori";
import { parse, parseHex } from "culori";
import { describe, expect, test } from "vitest";

import type { ColorScaleSpecification } from "@framework/components/ColorScaleSelector/colorScaleSelector";
import { ColorPalette } from "@lib/utils/ColorPalette";
import { ColorScale, ColorScaleGradientType, ColorScaleType } from "@lib/utils/ColorScale";
import { makeColorMapFunctionFromColorScale } from "@modules/_shared/DataProviderFramework/visualization/utils/colors";
import { makeSeismicPixelLookup } from "@modules/_shared/Intersection/seismicIntersectionUtils";

const COLOR_SCALE_SPEC: ColorScaleSpecification = {
    colorScale: new ColorScale({
        colorPalette: new ColorPalette({
            id: "test",
            name: "test",
            colors: ["#000000", "#111111", "#222222", "#333333", "#444444"],
        }),
        gradientType: ColorScaleGradientType.Sequential,
        type: ColorScaleType.Continuous,
        steps: 5,
        min: 0,
        max: 100,
    }),
    areBoundariesUserDefined: false,
};

describe("seismic fence pixels", () => {
    const palette = new ColorPalette({ id: "test", name: "test", colors: ["#b2182b", "#fff", "#2166ac"] });

    test.each([ColorScaleType.Continuous, ColorScaleType.Discrete])(
        "%s colors match the scale across an asymmetric midpoint, including clipping and step boundaries",
        (type) => {
            const scale = new ColorScale({
                colorPalette: palette,
                type,
                gradientType: ColorScaleGradientType.Diverging,
                steps: 4,
                min: -100,
                divMidPoint: 0,
                max: 1,
            });
            const lookup = makeSeismicPixelLookup(scale, 50);
            for (const value of [-110, -100, -50.001, -50, -0.001, 0, 0.13, 0.49999, 0.5, 1, 20]) {
                const expected = parseHex(scale.getColorForValue(value));
                if (!expected) throw new Error("Invalid reference color");
                const pixel = new Uint8ClampedArray(new Uint32Array([lookup(value)]).buffer);
                const tolerance = type === ColorScaleType.Discrete ? 0 : 1;
                for (const [i, channel] of [expected.r, expected.g, expected.b].entries()) {
                    expect(Math.abs(pixel[i] - Math.round(channel * 255))).toBeLessThanOrEqual(tolerance);
                }
                expect(pixel[3]).toBe(128);
            }
        },
    );

    test("a constant sequential range retains the upper palette color", () => {
        const scale = COLOR_SCALE_SPEC.colorScale.clone();
        scale.setRange(3, 3);
        const lookup = makeSeismicPixelLookup(scale, 100);
        expect(new Uint8ClampedArray(new Uint32Array([lookup(3)]).buffer)).toEqual(
            new Uint8ClampedArray([68, 68, 68, 255]),
        );
    });
});

describe("makeColorMapFunctionFromColorScale", () => {
    test("Maps to expected colors when values are unnormalized (raw values)", () => {
        const colorMapFunc = makeColorMapFunctionFromColorScale(COLOR_SCALE_SPEC, {
            valueMin: 0,
            valueMax: 100,
            denormalize: false, // use raw values as-is
        });

        expect(colorMapFunc).toBeInstanceOf(Function);
        if (!colorMapFunc) throw new Error("Color map function not created");

        const expectedHexes = ["#000000", "#111111", "#222222", "#333333", "#444444"];

        for (let i = 0; i < 5; i++) {
            const value = i * 25; // 0, 25, 50, 75, 100
            const expectedColorRgb = parse(expectedHexes[i]) as Rgb;

            expect(colorMapFunc(value)).toStrictEqual([
                (expectedColorRgb.r ?? 0) * 255,
                (expectedColorRgb.g ?? 0) * 255,
                (expectedColorRgb.b ?? 0) * 255,
                (expectedColorRgb.alpha ?? 1) * 255,
            ]);
        }
    });

    test("Maps to expected colors when values are normalized", () => {
        const colorMapFunc = makeColorMapFunctionFromColorScale(COLOR_SCALE_SPEC, {
            valueMin: 0,
            valueMax: 100,
            denormalize: true, // normalized inputs
        });

        expect(colorMapFunc).toBeInstanceOf(Function);
        if (!colorMapFunc) throw new Error("Color map function not created");

        const expectedHexes = ["#000000", "#111111", "#222222", "#333333", "#444444"];

        for (let i = 0; i < 5; i++) {
            const normalizedValue = i / 4; // 0, 0.25, ..., 1
            const expectedColorRgb = parse(expectedHexes[i]) as Rgb;

            expect(colorMapFunc(normalizedValue)).toStrictEqual([
                (expectedColorRgb.r ?? 0) * 255,
                (expectedColorRgb.g ?? 0) * 255,
                (expectedColorRgb.b ?? 0) * 255,
                (expectedColorRgb.alpha ?? 1) * 255,
            ]);
        }
    });
});
