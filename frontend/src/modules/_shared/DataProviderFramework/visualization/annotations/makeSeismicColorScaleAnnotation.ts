import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import type {
    Annotation,
    TransformerArgs,
} from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";
import { ColorScaleWithName } from "@modules/_shared/utils/ColorScaleWithName";

export function makeSeismicColorScaleAnnotation(
    { getSetting, getDataValueRange, id, name, isLoading }: TransformerArgs<[Setting.SEISMIC_COLOR_SCALE], any>,
    automaticMidPoint?: number,
): Annotation[] {
    const specification = getSetting(Setting.SEISMIC_COLOR_SCALE);
    const valueRange = getDataValueRange();

    if (!specification || !valueRange || isLoading) {
        return [];
    }

    const adjustedColorScale = specification.colorScale.clone();
    if (!specification.areBoundariesUserDefined) {
        const [min, max] = valueRange;
        const mid = automaticMidPoint ?? min + (max - min) / 2;
        adjustedColorScale.setRangeAndMidPoint(min, max, mid);
    }

    return [{ id, colorScale: ColorScaleWithName.fromColorScale(adjustedColorScale, name) }];
}
