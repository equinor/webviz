import { isEqual } from "lodash-es";

import { postGetSeismicFenceOptions } from "@api";
import { defaultContinuousDivergingColorPalettes } from "@framework/utils/colorPalettes";
import { assertNonNull } from "@lib/utils/assertNonNull";
import { ColorScale, ColorScaleGradientType, ColorScaleType } from "@lib/utils/ColorScale";
import type { SetupBindingsContext } from "@modules/_shared/DataProviderFramework/interfacesAndTypes/customSettingsHandler";
import type { PolylineWithSectionLengths } from "@modules/_shared/Intersection/intersectionPolylineTypes";
import { createSectionWiseResampledPolylineWithSectionLengths } from "@modules/_shared/Intersection/intersectionPolylineUtils";
import type { SeismicFenceData_trans } from "@modules/_shared/Intersection/seismicIntersectionTransform";
import { transformSeismicFenceData } from "@modules/_shared/Intersection/seismicIntersectionTransform";
import { createSeismicFencePolylineFromPolylineXy } from "@modules/_shared/Intersection/seismicIntersectionUtils";
import { makeFenceSourceId } from "@modules/_shared/utils/fence";

import type {
    CustomDataProviderImplementation,
    DataProviderAccessors,
    FetchDataParams,
} from "../../../interfacesAndTypes/customDataProviderImplementation";
import type { MakeSettingTypesMap } from "../../../interfacesAndTypes/utils";
import { Setting } from "../../../settings/settingsDefinitions";
import {
    createIntersectionPolylineWithSectionLengthsForField,
    fetchPlannedWellboreHeaders,
    fetchWellboreHeaders,
} from "../../dependencyFunctions/sharedHelperDependencyFunctions";
import { getAvailableIntersectionOptions } from "../../dependencyFunctions/sharedSettingUpdaterFunctions";

import { representationToApiRepresentation } from "./representationUtils";
import { bindSeismicCube, seismicCubeSettings } from "./seismicCubeBindings";

const intersectionSeismicSettings = [
    Setting.INTERSECTION,

    ...seismicCubeSettings,
    Setting.COLOR_SCALE,
    Setting.OPACITY_PERCENT,
] as const;
export type IntersectionSeismicSettings = typeof intersectionSeismicSettings;
type SettingsWithTypes = MakeSettingTypesMap<IntersectionSeismicSettings>;

export type IntersectionSeismicStoredData = {
    timeOrInterval: string;
    sourcePolylineWithSectionLengths: PolylineWithSectionLengths;
    seismicFencePolylineWithSectionLengths: PolylineWithSectionLengths;
};

export type IntersectionSeismicData = SeismicFenceData_trans & { source: { id: string; name: string } };

export class IntersectionSeismicProvider implements CustomDataProviderImplementation<
    IntersectionSeismicSettings,
    IntersectionSeismicData,
    IntersectionSeismicStoredData
> {
    settings = intersectionSeismicSettings;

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
        return `Seismic fence `;
    }

    doSettingsChangesRequireDataRefetch(prevSettings: SettingsWithTypes, newSettings: SettingsWithTypes): boolean {
        return (
            !prevSettings ||
            !isEqual(prevSettings.intersection, newSettings.intersection) ||
            !isEqual(prevSettings.ensemble, newSettings.ensemble) ||
            !isEqual(prevSettings.representation, newSettings.representation) ||
            !isEqual(prevSettings.realization, newSettings.realization) ||
            !isEqual(prevSettings.attribute, newSettings.attribute)
        );
    }

    makeValueRange({
        getData,
    }: DataProviderAccessors<IntersectionSeismicSettings, IntersectionSeismicData, IntersectionSeismicStoredData>):
        | [number, number]
        | null {
        const data = getData();
        if (!data) {
            return null;
        }

        // Fill value is NaN
        const minValue = data.fenceTracesFloat32Arr
            .filter((value) => !Number.isNaN(value))
            .reduce((acc, value) => Math.min(acc, value), Infinity);
        const maxValue = data.fenceTracesFloat32Arr
            .filter((value) => !Number.isNaN(value))
            .reduce((acc, value) => Math.max(acc, value), -Infinity);

        // Discard infinite scales
        if (minValue === Infinity || maxValue === -Infinity) {
            return null;
        }

        return [minValue, maxValue];
    }

    areCurrentSettingsValid({
        getSetting,
        getStoredData,
    }: DataProviderAccessors<
        IntersectionSeismicSettings,
        IntersectionSeismicData,
        IntersectionSeismicStoredData
    >): boolean {
        return (
            getSetting(Setting.INTERSECTION) !== null &&
            getSetting(Setting.ENSEMBLE) !== null &&
            getSetting(Setting.REALIZATION) !== null &&
            getSetting(Setting.ATTRIBUTE) !== null &&
            getSetting(Setting.REPRESENTATION) !== null &&
            getStoredData("timeOrInterval") !== null
        );
    }

    setupBindings(context: SetupBindingsContext<IntersectionSeismicSettings, IntersectionSeismicStoredData>): void {
        const { setting, makeSharedResult, storedData, queryClient, workbenchSession } = context;
        const selectedCube = bindSeismicCube(context);

        storedData("timeOrInterval").bindValue({
            read(read) {
                return { cube: read.sharedResult(selectedCube) };
            },
            resolve({ cube }) {
                return cube?.isoDateOrInterval ?? null;
            },
        });

        const wellboreHeader = makeSharedResult({
            debugName: "wellboreHeaders",
            read(read) {
                return {
                    fieldIdentifier: read.globalSetting("fieldId"),
                };
            },
            async resolve({ fieldIdentifier }, { abortSignal }) {
                return await fetchWellboreHeaders(fieldIdentifier, abortSignal, queryClient);
            },
        });

        const plannedWellboreHeader = makeSharedResult({
            debugName: "plannedWellboreHeaders",
            read(read) {
                return {
                    fieldIdentifier: read.globalSetting("fieldId"),
                };
            },
            async resolve({ fieldIdentifier }, { abortSignal }) {
                return await fetchPlannedWellboreHeaders(fieldIdentifier, abortSignal, queryClient);
            },
        });

        setting(Setting.INTERSECTION).bindValueConstraints({
            read(read) {
                return {
                    wellboreHeaders: read.sharedResult(wellboreHeader),
                    plannedWellboreHeaders: read.sharedResult(plannedWellboreHeader),
                    intersectionPolylines: read.globalSetting("intersectionPolylines"),
                    fieldId: read.globalSetting("fieldId"),
                };
            },
            resolve({ wellboreHeaders, plannedWellboreHeaders, intersectionPolylines, fieldId }) {
                const fieldIntersectionPolylines = intersectionPolylines.filter(
                    (intersectionPolyline) => intersectionPolyline.fieldId === fieldId,
                );

                return getAvailableIntersectionOptions(
                    wellboreHeaders ?? [],
                    fieldIntersectionPolylines,
                    plannedWellboreHeaders ?? [],
                );
            },
        });

        const intersectionPolylineWithSectionLengths = makeSharedResult({
            debugName: "intersectionPolylineWithSectionLengths",
            read(read) {
                return {
                    fieldIdentifier: read.globalSetting("fieldId"),
                    intersection: read.localSetting(Setting.INTERSECTION),
                };
            },
            async resolve({ fieldIdentifier, intersection }, { abortSignal }) {
                return await createIntersectionPolylineWithSectionLengthsForField(
                    fieldIdentifier,
                    intersection,
                    workbenchSession,
                    queryClient,
                    abortSignal,
                );
            },
        });

        storedData("sourcePolylineWithSectionLengths").bindValue({
            read(read) {
                return {
                    intersectionPolylineWithSectionLengths: read.sharedResult(intersectionPolylineWithSectionLengths),
                };
            },
            resolve({ intersectionPolylineWithSectionLengths }) {
                // If no intersection is selected, or polyline is empty, cancel update
                if (
                    !intersectionPolylineWithSectionLengths ||
                    intersectionPolylineWithSectionLengths.polylineUtmXy.length === 0
                ) {
                    return { polylineUtmXy: [], actualSectionLengths: [] };
                }

                return intersectionPolylineWithSectionLengths;
            },
        });

        storedData("seismicFencePolylineWithSectionLengths").bindValue({
            read(read) {
                return {
                    intersectionPolylineWithSectionLengths: read.sharedResult(intersectionPolylineWithSectionLengths),
                    cube: read.sharedResult(selectedCube),
                };
            },
            resolve({ intersectionPolylineWithSectionLengths, cube }) {
                // If no intersection is selected, or polyline is empty, cancel update
                if (
                    !cube ||
                    !intersectionPolylineWithSectionLengths ||
                    intersectionPolylineWithSectionLengths.polylineUtmXy.length === 0
                ) {
                    return { polylineUtmXy: [], actualSectionLengths: [] };
                }

                const sampleResolutionInMeters = Math.min(Math.abs(cube.spec.xInc), Math.abs(cube.spec.yInc)) / 2;

                // Resample the polyline, as seismic fence is created by one trace per (x,y) point in the polyline
                const resampledPolylineWithSectionLengths = createSectionWiseResampledPolylineWithSectionLengths(
                    intersectionPolylineWithSectionLengths,
                    sampleResolutionInMeters,
                );

                return resampledPolylineWithSectionLengths;
            },
        });
    }

    fetchData({
        getSetting,
        getStoredData,
        fetchQuery,
    }: FetchDataParams<
        IntersectionSeismicSettings,
        IntersectionSeismicData,
        IntersectionSeismicStoredData
    >): Promise<IntersectionSeismicData> {
        const sourceIntersection = assertNonNull(getSetting(Setting.INTERSECTION), "No intersection selected");

        const ensembleIdent = assertNonNull(getSetting(Setting.ENSEMBLE), "No ensemble selected");
        const realization = assertNonNull(getSetting(Setting.REALIZATION), "No realization number selected");
        const attribute = assertNonNull(getSetting(Setting.ATTRIBUTE), "No attribute selected");
        const timeOrInterval = assertNonNull(getStoredData("timeOrInterval"), "No seismic survey selected");
        const representation = assertNonNull(getSetting(Setting.REPRESENTATION), "No seismic representation selected");
        const seismicFencePolylineUtmXy = assertNonNull(
            getStoredData("seismicFencePolylineWithSectionLengths"),
            "No seismic fence polyline found in stored data",
        ).polylineUtmXy;

        if (seismicFencePolylineUtmXy.length < 4) {
            throw new Error("Invalid seismic fence polyline in stored data. Must contain at least two (x,y)-points");
        }

        const source = {
            id: makeFenceSourceId(sourceIntersection),
            name: sourceIntersection.name,
        };

        const apiSeismicFencePolyline = createSeismicFencePolylineFromPolylineXy(seismicFencePolylineUtmXy);
        const queryOptions = postGetSeismicFenceOptions({
            query: {
                case_uuid: ensembleIdent.getCaseUuid(),
                ensemble_name: ensembleIdent.getEnsembleName(),
                realization_num: realization,
                seismic_attribute: attribute,
                time_or_interval_str: timeOrInterval,
                representation: representationToApiRepresentation(representation),
            },
            body: {
                polyline: apiSeismicFencePolyline,
            },
        });

        const seismicFenceDataPromise = fetchQuery(queryOptions).then((data) => ({
            ...transformSeismicFenceData(data),
            source,
        }));

        return seismicFenceDataPromise;
    }
}
