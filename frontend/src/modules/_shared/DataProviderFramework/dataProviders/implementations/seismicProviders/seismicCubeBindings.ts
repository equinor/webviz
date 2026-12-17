import { getSeismicCubeMetaListOptions } from "@api";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";

import type { SetupBasicBindingsContext } from "../../../interfacesAndTypes/customSettingsHandler";
import { Representation } from "../../../settings/implementations/RepresentationSetting";
import { TimeType } from "../../../settings/implementations/TimeTypeSetting";
import { Setting } from "../../../settings/settingsDefinitions";
import {
    getAvailableEnsembleIdentsForField,
    getAvailableRealizationsForEnsembleIdent,
} from "../../dependencyFunctions/sharedSettingUpdaterFunctions";
import {
    classifyTimes,
    getAvailableTimeTypes,
    getSelectedTimeOrInterval,
    normalizeTimeOrInterval,
} from "../../dependencyFunctions/timeSelectionFunctions";

import type { IntersectionSeismicSettings } from "./IntersectionSeismicProvider";
import { representationToApiRepresentation } from "./representationUtils";
import type { SeismicSlicesSettings } from "./SeismicSlicesProvider";

export const seismicCubeSettings = [
    Setting.ENSEMBLE,
    Setting.REPRESENTATION,
    Setting.REALIZATION,
    Setting.ATTRIBUTE,
    Setting.TIME_TYPE,
    Setting.TIME_POINT,
    Setting.TIME_INTERVAL,
] as const;

export function bindSeismicCube<TSettings extends IntersectionSeismicSettings | SeismicSlicesSettings>({
    setting,
    makeSharedResult,
    queryClient,
}: SetupBasicBindingsContext<TSettings>) {
    setting(Setting.REALIZATION).bindAttributes({
        read(read) {
            return { representation: read.localSetting(Setting.REPRESENTATION) };
        },
        resolve({ representation }) {
            const enabled =
                representation === Representation.REALIZATION ||
                representation === Representation.OBSERVATION_PER_REALIZATION;
            return { enabled, visible: enabled };
        },
    });

    setting(Setting.ENSEMBLE).bindValueConstraints({
        read(read) {
            return {
                fieldId: read.globalSetting("fieldId"),
                ensembles: read.globalSetting("ensembles"),
            };
        },
        resolve({ fieldId, ensembles }) {
            return getAvailableEnsembleIdentsForField(fieldId, ensembles);
        },
    });

    setting(Setting.REALIZATION).bindValueConstraints({
        read(read) {
            return {
                ensembleIdent: read.localSetting(Setting.ENSEMBLE),
                realizationFilterFunction: read.globalSetting("realizationFilterFunction"),
            };
        },
        resolve({ ensembleIdent, realizationFilterFunction }) {
            return getAvailableRealizationsForEnsembleIdent(ensembleIdent, realizationFilterFunction);
        },
    });

    setting(Setting.REPRESENTATION).bindValueConstraints({
        resolve() {
            return [Representation.REALIZATION, Representation.OBSERVATION, Representation.OBSERVATION_PER_REALIZATION];
        },
    });

    const seismicCubeMetaList = makeSharedResult({
        debugName: "seismicCubeMetaList",
        read(read) {
            return { ensembleIdent: read.localSetting(Setting.ENSEMBLE) };
        },
        async resolve({ ensembleIdent }, { abortSignal }) {
            if (!ensembleIdent) {
                return null;
            }

            return await queryClient.fetchQuery(
                getSeismicCubeMetaListOptions({
                    query: {
                        case_uuid: ensembleIdent.getCaseUuid(),
                        ensemble_name: ensembleIdent.getEnsembleName(),
                        ...makeCacheBustingQueryParam(ensembleIdent),
                    },
                    signal: abortSignal,
                }),
            );
        },
    });

    const depthCubes = makeSharedResult({
        debugName: "seismicDepthCubes",
        read(read) {
            return {
                cubes: read.sharedResult(seismicCubeMetaList),
                representation: read.localSetting(Setting.REPRESENTATION),
            };
        },
        resolve({ cubes, representation }) {
            if (!cubes || !representation) {
                return [];
            }
            const apiRepresentation = representationToApiRepresentation(representation);
            return cubes.filter((cube) => cube.isDepth && cube.representation === apiRepresentation);
        },
    });

    setting(Setting.ATTRIBUTE).bindValueConstraints({
        read(read) {
            return { cubes: read.sharedResult(depthCubes) };
        },
        resolve({ cubes }) {
            return Array.from(new Set(cubes?.map((cube) => cube.seismicAttribute))).sort();
        },
    });

    const surveys = makeSharedResult({
        debugName: "seismicSurveys",
        read(read) {
            return {
                cubes: read.sharedResult(depthCubes),
                attribute: read.localSetting(Setting.ATTRIBUTE),
            };
        },
        resolve({ cubes, attribute }) {
            const matching =
                cubes?.filter((cube) => cube.seismicAttribute === attribute && cube.isoDateOrInterval) ?? [];
            return { cubes: matching, times: classifyTimes(matching.map((cube) => cube.isoDateOrInterval)) };
        },
    });

    setting(Setting.TIME_TYPE).bindValueConstraints({
        read(read) {
            return { surveys: read.sharedResult(surveys) };
        },
        resolve({ surveys }) {
            return surveys ? getAvailableTimeTypes(surveys.times, { supportsComputedInterval: false }) : [];
        },
    });

    for (const [key, type] of [
        [Setting.TIME_POINT, TimeType.TIME_POINT],
        [Setting.TIME_INTERVAL, TimeType.INTERVAL],
    ] as const) {
        setting(key).bindValueConstraints({
            read(read) {
                return { surveys: read.sharedResult(surveys) };
            },
            resolve({ surveys }) {
                if (!surveys) {
                    return [];
                }
                return type === TimeType.TIME_POINT ? surveys.times.timePoints : surveys.times.intervals;
            },
        });
        setting(key).bindAttributes({
            read(read) {
                return { timeType: read.localSetting(Setting.TIME_TYPE) };
            },
            resolve({ timeType }) {
                const visible = timeType === type;
                return { visible, enabled: visible };
            },
        });
    }

    return makeSharedResult({
        debugName: "selectedSeismicCube",
        read(read) {
            return {
                surveys: read.sharedResult(surveys),
                timeType: read.localSetting(Setting.TIME_TYPE),
                timePoint: read.localSetting(Setting.TIME_POINT),
                timeInterval: read.localSetting(Setting.TIME_INTERVAL),
            };
        },
        resolve({ surveys, ...selection }) {
            const selected = getSelectedTimeOrInterval(selection);
            if (!surveys || !selected) {
                return null;
            }
            // Keep the original SUMO timestamp for the exact API filter.
            return (
                surveys.cubes.find((cube) => cube.isoDateOrInterval === selected) ??
                surveys.cubes.find((cube) => normalizeTimeOrInterval(cube.isoDateOrInterval) === selected) ??
                null
            );
        },
    });
}
