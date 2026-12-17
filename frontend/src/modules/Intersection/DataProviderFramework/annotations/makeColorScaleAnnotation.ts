import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import type {
    Annotation,
    TransformerArgs,
} from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";
import { ColorScaleWithName } from "@modules/_shared/utils/ColorScaleWithName";

import { createGridColorScaleValues, createSeismicColorScaleValues } from "../utils/colorScaleUtils";

function makeColorScaleAnnotation<TScale extends Setting.COLOR_SCALE | Setting.SEISMIC_COLOR_SCALE>({
    getSetting,
    getDataValueRange,
    id,
    isLoading,
    scaleSetting,
    createColorScaleValues,
}: TransformerArgs<[TScale, Setting.ATTRIBUTE], any, any, any> & {
    scaleSetting: TScale;
    createColorScaleValues: (valueRange: readonly [number, number]) => { min: number; max: number; mid: number };
}): Annotation[] {
    const colorScaleSpec = getSetting(scaleSetting);
    const colorScale = colorScaleSpec?.colorScale;
    const useCustomColorScaleBoundaries = colorScaleSpec?.areBoundariesUserDefined ?? false;
    const valueRange = getDataValueRange();
    const attribute = getSetting(Setting.ATTRIBUTE);

    if (!colorScale || !valueRange || !attribute || isLoading) {
        return [];
    }

    // Adjust color scale boundaries
    const adjustedColorScale = colorScale.clone();
    if (!useCustomColorScaleBoundaries) {
        const { min, max, mid } = createColorScaleValues(valueRange);
        adjustedColorScale.setRangeAndMidPoint(min, max, mid);
    }

    return [{ id, colorScale: ColorScaleWithName.fromColorScale(adjustedColorScale, attribute) }];
}

export function makeGridColorScaleAnnotation(
    args: TransformerArgs<[Setting.COLOR_SCALE, Setting.ATTRIBUTE], any, any, any>,
): Annotation[] {
    return makeColorScaleAnnotation({
        ...args,
        scaleSetting: Setting.COLOR_SCALE,
        createColorScaleValues: createGridColorScaleValues,
    });
}

export function makeSeismicColorScaleAnnotation(
    args: TransformerArgs<[Setting.SEISMIC_COLOR_SCALE, Setting.ATTRIBUTE], any, any, any>,
): Annotation[] {
    return makeColorScaleAnnotation({
        ...args,
        scaleSetting: Setting.SEISMIC_COLOR_SCALE,
        createColorScaleValues: createSeismicColorScaleValues,
    });
}
