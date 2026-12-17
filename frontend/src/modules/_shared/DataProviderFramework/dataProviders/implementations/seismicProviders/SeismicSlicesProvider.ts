import { isEqual } from "lodash-es";

import { type SeismicCubeMeta_api, getSeismicSlicesOptions } from "@api";
import { defaultContinuousDivergingColorPalettes } from "@framework/utils/colorPalettes";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { assertNonNull } from "@lib/utils/assertNonNull";
import { ColorScale, ColorScaleGradientType, ColorScaleType } from "@lib/utils/ColorScale";
import { NO_UPDATE } from "@modules/_shared/DataProviderFramework/delegates/_utils/Dependency";
import type {
    CustomDataProviderImplementation,
    DataProviderAccessors,
    FetchDataParams,
} from "@modules/_shared/DataProviderFramework/interfacesAndTypes/customDataProviderImplementation";
import type { SetupBindingsContext } from "@modules/_shared/DataProviderFramework/interfacesAndTypes/customSettingsHandler";
import type { MakeSettingTypesMap } from "@modules/_shared/DataProviderFramework/interfacesAndTypes/utils";
import { areSliceCoordinatesValid } from "@modules/_shared/DataProviderFramework/settings/implementations/SeismicSliceSetting";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";

import { bindSeismicCube, seismicCubeSettings } from "./seismicCubeBindings";
import { type SeismicSliceData_trans, transformSeismicSlice } from "./transformSeismicSlice";

const seismicSlicesSettings = [
    ...seismicCubeSettings,
    Setting.SEISMIC_SLICES,
    Setting.COLOR_SCALE,
    Setting.OPACITY_PERCENT,
] as const;
export type SeismicSlicesSettings = typeof seismicSlicesSettings;
type SettingsWithTypes = MakeSettingTypesMap<SeismicSlicesSettings>;

export type SeismicSlicesData = {
    inline: SeismicSliceData_trans;
    crossline: SeismicSliceData_trans;
    depthSlice: SeismicSliceData_trans;
};

export type SeismicSlicesStoredData = {
    seismicCubeMeta: SeismicCubeMeta_api;
    seismicSlices: [number, number, number];
};

export class SeismicSlicesProvider implements CustomDataProviderImplementation<
    SeismicSlicesSettings,
    SeismicSlicesData,
    SeismicSlicesStoredData
> {
    settings = seismicSlicesSettings;

    getDefaultSettingsValues() {
        const defaultColorPalette =
            defaultContinuousDivergingColorPalettes.find((elm) => elm.getId() === "red-to-blue") ??
            defaultContinuousDivergingColorPalettes[0];

        const defaultColorScale = new ColorScale({
            colorPalette: defaultColorPalette,
            gradientType: ColorScaleGradientType.Diverging,
            type: ColorScaleType.Continuous,
            steps: 10,
        });

        return {
            [Setting.COLOR_SCALE]: {
                colorScale: defaultColorScale,
                areBoundariesUserDefined: false,
            },
            [Setting.OPACITY_PERCENT]: 100,
        };
    }

    getDefaultName(): string {
        return "Seismic Slices";
    }

    doSettingsChangesRequireDataRefetch(
        prevSettings: SettingsWithTypes | null,
        newSettings: SettingsWithTypes,
    ): boolean {
        return (
            !prevSettings ||
            !isEqual(prevSettings[Setting.ENSEMBLE], newSettings[Setting.ENSEMBLE]) ||
            !isEqual(prevSettings[Setting.REALIZATION], newSettings[Setting.REALIZATION]) ||
            !isEqual(prevSettings[Setting.ATTRIBUTE], newSettings[Setting.ATTRIBUTE]) ||
            !isEqual(prevSettings[Setting.REPRESENTATION], newSettings[Setting.REPRESENTATION])
        );
    }

    areCurrentSettingsValid({
        getStoredData,
        getSetting,
        getSettingValueConstraints,
    }: DataProviderAccessors<SeismicSlicesSettings, SeismicSlicesData, SeismicSlicesStoredData>): boolean {
        const appliedSlices = getStoredData("seismicSlices");
        const bounds = getSettingValueConstraints(Setting.SEISMIC_SLICES);
        return (
            getSetting(Setting.ENSEMBLE) !== null &&
            getSetting(Setting.REALIZATION) !== null &&
            getSetting(Setting.ATTRIBUTE) !== null &&
            getSetting(Setting.REPRESENTATION) !== null &&
            appliedSlices !== null &&
            bounds !== null &&
            areSliceCoordinatesValid(appliedSlices, bounds) &&
            getStoredData("seismicCubeMeta") !== null
        );
    }

    makeValueRange(
        accessors: DataProviderAccessors<SeismicSlicesSettings, SeismicSlicesData, SeismicSlicesStoredData>,
    ): [number, number] | null {
        const data = accessors.getData();
        if (!data) {
            return null;
        }

        return [
            Math.min(data.inline.value_min, data.crossline.value_min, data.depthSlice.value_min),
            Math.max(data.inline.value_max, data.crossline.value_max, data.depthSlice.value_max),
        ];
    }

    fetchData({
        getSetting,
        getStoredData,
        fetchQuery,
    }: FetchDataParams<SeismicSlicesSettings, SeismicSlicesData, SeismicSlicesStoredData>): Promise<SeismicSlicesData> {
        const ensembleIdent = getSetting(Setting.ENSEMBLE);
        const realizationNum = getSetting(Setting.REALIZATION);
        const attribute = getSetting(Setting.ATTRIBUTE);
        const cube = assertNonNull(getStoredData("seismicCubeMeta"), "No seismic cube selected");
        const slices = assertNonNull(getStoredData("seismicSlices"), "No seismic slices applied");

        const queryOptions = getSeismicSlicesOptions({
            query: {
                case_uuid: ensembleIdent?.getCaseUuid() ?? "",
                ensemble_name: ensembleIdent?.getEnsembleName() ?? "",
                realization_num: realizationNum ?? 0,
                seismic_attribute: attribute ?? "",
                time_or_interval_str: cube.isoDateOrInterval,
                representation: cube.representation,
                inline_number: slices[0],
                crossline_number: slices[1],
                depth_slice_number: slices[2],
                ...makeCacheBustingQueryParam(ensembleIdent ?? null),
            },
        });

        return fetchQuery({
            ...queryOptions,
        }).then((data) => ({
            inline: transformSeismicSlice(data[0]),
            crossline: transformSeismicSlice(data[1]),
            depthSlice: transformSeismicSlice(data[2]),
        }));
    }

    setupBindings(context: SetupBindingsContext<SeismicSlicesSettings, SeismicSlicesStoredData>): void {
        const { setting, storedData } = context;
        const selectedCube = bindSeismicCube(context);

        storedData("seismicCubeMeta").bindValue({
            read(read) {
                return { cube: read.sharedResult(selectedCube) };
            },
            resolve({ cube }) {
                return cube;
            },
        });

        setting(Setting.SEISMIC_SLICES).bindValueConstraints({
            read(read) {
                return { seismicInfo: read.sharedResult(selectedCube) };
            },
            resolve({ seismicInfo }) {
                if (!seismicInfo) {
                    return [
                        [0, 0, 1],
                        [0, 0, 1],
                        [0, 0, 1],
                    ];
                }

                const xMin = 0;
                const xMax = seismicInfo.spec.numCols - 1;
                const xInc = 1;

                const yMin = 0;
                const yMax = seismicInfo.spec.numRows - 1;
                const yInc = 1;

                const zMin = seismicInfo.spec.zOrigin;
                const zMax =
                    seismicInfo.spec.zOrigin +
                    seismicInfo.spec.zInc * seismicInfo.spec.zFlip * (seismicInfo.spec.numLayers - 1);
                const zInc = seismicInfo.spec.zInc;

                return [
                    [xMin, xMax, xInc],
                    [yMin, yMax, yInc],
                    [zMin, zMax, zInc],
                ];
            },
        });

        storedData("seismicSlices").bindValue({
            read(read) {
                return {
                    seismicSlices: read.localSetting(Setting.SEISMIC_SLICES),
                };
            },
            resolve({ seismicSlices }) {
                if (!seismicSlices) {
                    return null;
                }

                if (seismicSlices.applied) {
                    return seismicSlices.value;
                }

                return NO_UPDATE;
            },
        });
    }
}
