import {
    ColorScaleSelector,
    type ColorScaleSpecification,
} from "@framework/components/ColorScaleSelector/colorScaleSelector";
import { defaultContinuousDivergingColorPalettes } from "@framework/utils/colorPalettes";
import {
    ColorScale,
    ColorScaleGradientType,
    type ColorScaleSerialization,
    ColorScaleType,
} from "@lib/utils/ColorScale";

import type { DashboardSettingComponentProps } from "../DashboardSettingDefinition";
import { DashboardSettingRegistry } from "../DashboardSettingRegistry";

function describeRange({ colorScale, areBoundariesUserDefined }: ColorScaleSpecification): string {
    return areBoundariesUserDefined ? `Range: ${colorScale.getMin()} to ${colorScale.getMax()}` : "Range: per layer";
}

function DashboardSeismicColorScale(props: DashboardSettingComponentProps<ColorScaleSpecification, null>) {
    return (
        <>
            <ColorScaleSelector
                workbenchSettings={props.workbenchSettings}
                colorScaleSpecification={props.value}
                onChange={props.onValueChange}
            />
            <div className="text-neutral-subtle text-xs">{describeRange(props.value)}</div>
        </>
    );
}

function deserializeValue(value: unknown): ColorScaleSpecification {
    const { colorScale, areBoundariesUserDefined } = value as {
        colorScale: ColorScaleSerialization;
        areBoundariesUserDefined: boolean;
    };
    if (
        typeof areBoundariesUserDefined !== "boolean" ||
        !Object.values(ColorScaleType).includes(colorScale.type) ||
        !Object.values(ColorScaleGradientType).includes(colorScale.gradientType) ||
        typeof colorScale.min !== "number" ||
        typeof colorScale.max !== "number" ||
        !Number.isFinite(colorScale.max - colorScale.min) ||
        colorScale.min >= colorScale.max ||
        !Number.isFinite(colorScale.divMidPoint) ||
        !Number.isInteger(colorScale.steps) ||
        colorScale.steps < 1 ||
        typeof colorScale.colorPalette.id !== "string" ||
        typeof colorScale.colorPalette.name !== "string" ||
        !Array.isArray(colorScale.colorPalette.colors) ||
        colorScale.colorPalette.colors.length < 2
    ) {
        throw new Error("Invalid seismic color scale");
    }
    return { colorScale: ColorScale.fromSerialized(colorScale), areBoundariesUserDefined };
}

export const SEISMIC_COLOR_SCALE_DASHBOARD_SETTING = DashboardSettingRegistry.registerDashboardSetting<
    ColorScaleSpecification,
    null
>({
    key: "seismicColorScale",
    label: "Seismic color scale",
    defaultValue: {
        areBoundariesUserDefined: false,
        colorScale: new ColorScale({
            colorPalette: defaultContinuousDivergingColorPalettes[0],
            gradientType: ColorScaleGradientType.Diverging,
            type: ColorScaleType.Continuous,
            steps: 10,
            min: -1,
            max: 1,
            divMidPoint: 0,
        }),
    },
    initialConstraints: null,
    serializeValue: ({ colorScale, areBoundariesUserDefined }) => ({
        colorScale: colorScale.serialize(),
        areBoundariesUserDefined,
    }),
    deserializeValue,
    valueRepresentation: (value) => `${value.colorScale.getColorPalette().getName()} (${describeRange(value)})`,
    Component: DashboardSeismicColorScale,
});
