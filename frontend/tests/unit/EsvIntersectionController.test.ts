import { expect, test, vi } from "vitest";

import { defaultContinuousDivergingColorPalettes } from "@framework/utils/colorPalettes";
import { ColorScale, ColorScaleGradientType, ColorScaleType } from "@lib/utils/ColorScale";
import {
    EsvIntersectionController,
    EsvIntersectionLifeCycleState,
} from "@modules/_shared/components/EsvIntersection/EsvIntersectionController";
import { SeismicLayer } from "@modules/_shared/components/EsvIntersection/EsvLayer";
import { SeismicLayer as RenderedSeismicLayer } from "@modules/_shared/components/EsvIntersection/layers/SeismicLayer";

function makeFence(traces: Float32Array) {
    return new SeismicLayer("fence", {
        data: {
            source: { id: "line", name: "Line" },
            minFenceDepth: 0,
            maxFenceDepth: 10,
            numTraces: 2,
            numSamplesPerTrace: 2,
            fenceTracesArray: traces,
            trajectoryFenceProjection: [
                [0, 0],
                [10, 0],
            ],
            propertyName: "Amplitude",
            propertyUnit: "",
            colorScale: new ColorScale({
                colorPalette: defaultContinuousDivergingColorPalettes[0],
                type: ColorScaleType.Continuous,
                gradientType: ColorScaleGradientType.Diverging,
                steps: 10,
            }),
        },
    });
}

function mountFence(traces: Float32Array) {
    const controller = new EsvIntersectionController();
    // Exercise real layer synchronization without mounting the WebGL canvas.
    Object.assign(controller, {
        _lifeCycleState: EsvIntersectionLifeCycleState.INITIALIZED,
        _esvController: { addLayer: vi.fn() },
        _pixiRenderApplication: {},
        _interactionHandler: { removeLayer: vi.fn() },
    });
    const fence = makeFence(traces);
    controller.setLayers([fence]);
    const rendered = controller["_esvLayerMap"].get(fence.id);
    if (!(rendered instanceof RenderedSeismicLayer)) throw new Error("Missing rendered fence");
    const update = vi.spyOn(rendered, "onUpdate").mockImplementation(() => {});
    const snapshot = () => controller["_userLayerMap"].get(fence.id);
    return { controller, fence, rendered, update, snapshot };
}

test("renderer mutations stay isolated and an in-place source edit reaches the renderer once", () => {
    const traces = new Float32Array([1, NaN, -4, 8]);
    const { controller, fence, rendered, update } = mountFence(traces);
    const initial = rendered.getData()?.fenceTracesArray;
    if (!initial) throw new Error("Missing rendered samples");
    expect(initial).toEqual(traces);
    initial[0] = 99;
    expect(traces[0]).toBe(1);
    controller.setLayers([fence]);
    expect(update).not.toHaveBeenCalled();

    traces[2] = -7;
    controller.setLayers([fence]);
    expect(update).toHaveBeenCalledTimes(1);
    const updated = update.mock.calls[0][0].data?.fenceTracesArray;
    if (!updated) throw new Error("Missing updated samples");
    expect(updated).toEqual(traces);
    updated[2] = 42;
    expect(traces[2]).toBe(-7);
    controller.setLayers([fence]);
    expect(update).toHaveBeenCalledTimes(1);
});

test("equivalent fence data reuses the snapshot until a sample changes", () => {
    const traces = new Float32Array([1, NaN, -4, 8]);
    const { controller, fence, snapshot } = mountFence(traces);
    const original = snapshot();
    expect(original).toBeDefined();
    controller.setLayers([makeFence(traces.slice())]);
    expect(snapshot()).toBe(original);

    traces[1] = 0;
    controller.setLayers([fence]);
    expect(snapshot()).not.toBe(original);
});
