import { formatHex } from "culori";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
    type SeismicCubeMeta_api,
    SeismicRepresentation_api,
    SurfaceAttributeType_api,
    SurfaceTimeType_api,
} from "@api";
import { DashboardSettingsService } from "@framework/DashboardSettings/DashboardSettingsService";
import { SEISMIC_COLOR_SCALE_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/seismicColorScale";
import { TIME_INTERVAL_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/timeInterval";
import { EnsembleFingerprintStore } from "@framework/EnsembleFingerprintStore";
import { RegularEnsemble } from "@framework/RegularEnsemble";
import { IntersectionType } from "@framework/types/intersection";
import { defaultContinuousDivergingColorPalettes } from "@framework/utils/colorPalettes";
import { ColorScale, ColorScaleGradientType, ColorScaleType } from "@lib/utils/ColorScale";
import { ScopedQueryController } from "@lib/utils/ScopedQueryController";
import { CustomDataProviderType } from "@modules/3DViewer/DataProviderFramework/customDataProviderTypes";
import { DataProviderRegistry } from "@modules/_shared/DataProviderFramework/dataProviders/DataProviderRegistry";
import { DataProviderType } from "@modules/_shared/DataProviderFramework/dataProviders/dataProviderTypes";
import * as intersectionHelpers from "@modules/_shared/DataProviderFramework/dataProviders/dependencyFunctions/sharedHelperDependencyFunctions";
import { SeismicSlicesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/seismicProviders/SeismicSlicesProvider";
import type { SharedSetting } from "@modules/_shared/DataProviderFramework/framework/SharedSetting/SharedSetting";
import { SerializedType } from "@modules/_shared/DataProviderFramework/interfacesAndTypes/serialization";
import { TimeType } from "@modules/_shared/DataProviderFramework/settings/implementations/TimeTypeSetting";
import { SettingRegistry } from "@modules/_shared/DataProviderFramework/settings/SettingRegistry";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import { makeColorMapFunctionFromColorScale } from "@modules/_shared/DataProviderFramework/visualization/utils/colors";
import { makeSeismicColorScaleAnnotation as makeFenceLegend } from "@modules/Intersection/DataProviderFramework/annotations/makeColorScaleAnnotation";

import {
    findItem,
    findProvider,
    getProviderSetting,
    makeDataProviderManager,
    managerState,
    settle,
    sharedSetting,
} from "../../utils/dataProviderFramework";

DataProviderRegistry.registerDataProvider(CustomDataProviderType.SEISMIC_SLICES, SeismicSlicesProvider);

const first = "2018-01-01";
const second = "2020-01-01T12:00:00";
const interval = `${first}/${second}`;
const commonInterval = `${first}T00:00:00/2019-01-01T00:00:00`;
const polyline = {
    id: "line",
    name: "Line",
    color: "red",
    path: [
        [0, 0],
        [20, 0],
    ],
    fieldId: "field",
};
const intersection = JSON.stringify({ type: IntersectionType.CUSTOM_POLYLINE, uuid: polyline.id, name: polyline.name });
const traces = { element_type: "float32", data_b64str: "AAAAAA==" };

function cube(isoDateOrInterval: string, increment = 10): SeismicCubeMeta_api {
    return {
        seismicAttribute: "Amplitude",
        isoDateOrInterval,
        isDepth: true,
        representation: SeismicRepresentation_api.MODELLED,
        unit: "",
        bbox: { xmin: 0, xmax: 20, ymin: 0, ymax: 20, zmin: 0, zmax: 20 },
        spec: {
            numCols: 20 / increment + 1,
            numRows: 3,
            numLayers: 3,
            xOrigin: 0,
            yOrigin: 0,
            zOrigin: 0,
            xInc: increment,
            yInc: 20,
            zInc: 10,
            yFlip: 1,
            zFlip: 1,
            rotationDeg: 0,
        },
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(EnsembleFingerprintStore, "getFingerprintFromEnsembleIdentString").mockReturnValue("fingerprint");
    vi.spyOn(intersectionHelpers, "fetchWellboreHeaders").mockResolvedValue([]);
    vi.spyOn(intersectionHelpers, "fetchPlannedWellboreHeaders").mockResolvedValue([]);
    vi.spyOn(intersectionHelpers, "createIntersectionPolylineWithSectionLengthsForField").mockResolvedValue({
        polylineUtmXy: [0, 0, 20, 0],
        actualSectionLengths: [20],
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

function createManager(dashboardSettingsService?: DashboardSettingsService) {
    const ensemble = new RegularEnsemble(
        "asset",
        ["field"],
        "11111111-1111-4111-8111-111111111111",
        "case",
        "ens",
        "sc",
        [0],
        [],
        null,
        null,
        "",
    );
    const manager = makeDataProviderManager(
        {
            fieldId: "field",
            ensembles: [ensemble],
            realizationFilterFunction: () => [0],
            intersectionPolylines: [polyline],
        },
        dashboardSettingsService,
    );
    const cubes = [
        { ...cube("2017-01-01"), isDepth: false },
        { ...cube("2019-01-01"), representation: SeismicRepresentation_api.OBSERVED_CASE },
        { ...cube(first, 2), representation: SeismicRepresentation_api.OBSERVED_REALIZATION },
        cube(second),
        cube(first),
        cube(interval, 20),
        cube(commonInterval),
    ];
    vi.spyOn(manager.getQueryClient(), "fetchQuery").mockImplementation(async ({ queryKey }) => {
        const [key] = queryKey;
        if (!key || typeof key !== "object" || !("_id" in key)) {
            throw new Error("Missing metadata query id");
        }
        if (key._id === "getObservedSurfacesMetadata") {
            return {
                surfaces: [
                    {
                        name: "Top reservoir",
                        attribute: { kind: "TAGNAME", tag_name: "Amplitude" },
                        attribute_type: SurfaceAttributeType_api.SEISMIC,
                        time_type: SurfaceTimeType_api.INTERVAL,
                    },
                ],
                surface_names_in_strat_order: ["Top reservoir"],
                time_intervals_iso_str: [commonInterval, `${first}T00:00:00Z/${second}Z`],
            };
        }
        if (key._id === "getGridModelsInfo") {
            return [
                {
                    grid_name: "Grid",
                    property_info_arr: [
                        { property_name: "PRESSURE", iso_date_or_interval: first },
                        { property_name: "PRESSURE", iso_date_or_interval: "2019-01-01" },
                        { property_name: "PRESSURE", iso_date_or_interval: "2018-01-01/2019-01-01" },
                        { property_name: "SWAT", iso_date_or_interval: "2019-01-01/2020-01-01" },
                    ],
                },
            ];
        }
        if (key._id === "getSeismicCubeMetaList") {
            return cubes;
        }
        throw new Error(`Unexpected metadata query: ${key._id}`);
    });
    return manager;
}

function layerState(dataProviderType: string, settings: Record<string, string>) {
    return {
        id: dataProviderType,
        type: SerializedType.DATA_PROVIDER,
        name: dataProviderType,
        visible: true,
        expanded: true,
        dataProviderType,
        settings,
    } as const;
}

test.each([
    { samples: [NaN, 5, -3, NaN, 9], range: [-3, 9] },
    { samples: [NaN, 4, 4], range: [4, 4] },
    { samples: [NaN, NaN], range: null },
    { samples: [], range: null },
])("seismic fence range ignores missing samples in $samples", async ({ samples, range }) => {
    const manager = createManager();
    const bytes = new Uint8Array(new Float32Array(samples).buffer);
    vi.spyOn(ScopedQueryController.prototype, "fetchQuery").mockResolvedValue({
        fence_traces_b64arr: { element_type: "float32", data_b64str: btoa(String.fromCharCode(...bytes)) },
    });
    manager.deserializeState(managerState([layerState(DataProviderType.INTERSECTION_SEISMIC, { intersection })]));
    await settle(manager);

    const provider = findProvider(manager, DataProviderType.INTERSECTION_SEISMIC);
    expect(provider.getData()).not.toBeNull();
    expect(provider.getDataValueRange()).toEqual(range);
});

test("dashboard seismic colors override local and group scales without refetching or affecting other scales", async () => {
    const service = new DashboardSettingsService();
    const fence = createManager(service);
    const map = createManager(service);
    const slices = createManager(service);
    const fetchData = vi.spyOn(ScopedQueryController.prototype, "fetchQuery").mockResolvedValue({
        fence_traces_b64arr: traces,
        values_b64arr: traces,
    });
    const key = Setting.SEISMIC_COLOR_SCALE;
    const local = SettingRegistry.makeSetting(key).getValue();
    const groupScale = { colorScale: local?.colorScale.serialize(), areBoundariesUserDefined: true };
    fence.deserializeState(managerState([layerState(DataProviderType.INTERSECTION_SEISMIC, { intersection })]));
    map.deserializeState(
        managerState([
            sharedSetting("Map colors", key, groupScale),
            layerState(DataProviderType.SEISMIC_4D_SURFACE, {}),
        ]),
    );
    await settle(fence);
    await settle(map);
    fetchData.mockResolvedValue(Array(3).fill({ slice_traces_b64arr: traces }));
    slices.deserializeState(managerState([layerState(CustomDataProviderType.SEISMIC_SLICES, {})]));
    await settle(slices);
    fetchData.mockClear();

    const fenceProvider = findProvider(fence, DataProviderType.INTERSECTION_SEISMIC);
    const fenceScale = getProviderSetting(fenceProvider, key);
    const mapScale = getProviderSetting(findProvider(map, DataProviderType.SEISMIC_4D_SURFACE), key);
    const sliceScale = getProviderSetting(findProvider(slices, CustomDataProviderType.SEISMIC_SLICES), key);
    const gridScale = SettingRegistry.makeSetting(Setting.COLOR_SCALE);
    const depthScale = SettingRegistry.makeSetting(Setting.DEPTH_COLOR_SCALE);
    gridScale.connectDashboardSettingsService(service);
    depthScale.connectDashboardSettingsService(service);

    const dashboard = service.addSetting(SEISMIC_COLOR_SCALE_DASHBOARD_SETTING);
    const colorScale = new ColorScale({
        colorPalette: defaultContinuousDivergingColorPalettes[1],
        type: ColorScaleType.Continuous,
        gradientType: ColorScaleGradientType.Diverging,
        steps: 10,
        min: -20,
        max: 10,
        divMidPoint: -2,
    });
    dashboard.setValue({ colorScale, areBoundariesUserDefined: true });
    await settle(map);
    await settle(fence);
    await settle(slices);
    expect(fetchData).not.toHaveBeenCalled();
    expect(gridScale.isDashboardControlled()).toBe(false);
    expect(depthScale.isDashboardControlled()).toBe(false);
    for (const scale of [fenceScale, mapScale, sliceScale]) {
        expect(scale.getValue()).toEqual(dashboard.getValue());
    }
    const saved = JSON.parse(JSON.stringify(service.serializeState()));
    service.removeSetting(SEISMIC_COLOR_SCALE_DASHBOARD_SETTING);
    expect(fenceScale.getValue()).toEqual(local);
    expect(sliceScale.getValue()).toEqual(local);
    expect(mapScale.getValue()).toEqual({ ...local, areBoundariesUserDefined: true });

    service.deserializeState(saved);
    const mapColor = makeColorMapFunctionFromColorScale(mapScale.getValue(), {
        valueMin: -6,
        valueMax: 2,
        denormalize: true,
    });
    const [legend] = makeFenceLegend({
        ...fenceProvider.makeAccessors(),
        id: "fence",
        name: "Fence",
        isLoading: false,
        getDataValueRange: () => [-50, 50],
        getInjectedData: () => ({}),
        memoize: (_key, _deps, compute) => compute(),
    });
    expect(legend.colorScale.serialize()).toEqual(colorScale.serialize());
    if (!mapColor) throw new Error("Expected a seismic surface color map");
    for (const value of [-6, -2, 2]) {
        const [r, g, b] = mapColor((value + 6) / 8);
        expect(formatHex({ mode: "rgb", r: r / 255, g: g / 255, b: b / 255 })).toBe(
            legend.colorScale.getColorForValue(value),
        );
    }
});

test("one dashboard interval controls an Intersection fence and a 2D Viewer Seismic 4D surface", async () => {
    const service = new DashboardSettingsService();
    const fence = createManager(service);
    const map = createManager(service);
    const fetchData = vi.spyOn(ScopedQueryController.prototype, "fetchQuery").mockResolvedValue({
        fence_traces_b64arr: traces,
        values_b64arr: traces,
    });
    const dashboardInterval = service.addSetting(TIME_INTERVAL_DASHBOARD_SETTING);
    fence.deserializeState(
        managerState([
            sharedSetting("Shared interval", Setting.TIME_INTERVAL, commonInterval),
            layerState(DataProviderType.INTERSECTION_SEISMIC, {
                intersection,
                [Setting.TIME_TYPE]: JSON.stringify(TimeType.INTERVAL),
            }),
        ]),
    );
    map.deserializeState(
        managerState([
            layerState(DataProviderType.SEISMIC_4D_SURFACE, {
                [Setting.TIME_INTERVAL]: JSON.stringify(commonInterval),
            }),
        ]),
    );
    await settle(fence);
    await settle(map);

    const fenceTime = getProviderSetting(
        findProvider(fence, DataProviderType.INTERSECTION_SEISMIC),
        Setting.TIME_INTERVAL,
    );
    const mapTime = getProviderSetting(findProvider(map, DataProviderType.SEISMIC_4D_SURFACE), Setting.TIME_INTERVAL);
    expect(dashboardInterval.getConstraints()).toEqual([`${first}/2019-01-01`, `${interval}Z`]);
    expect(fenceTime.getValue()).toBe(commonInterval);
    expect(mapTime.getValue()).toBe(commonInterval);
    fetchData.mockClear();
    dashboardInterval.setValue(`${interval}Z`);
    await settle(fence);
    await settle(map);

    expect(fetchData).toHaveBeenCalledTimes(2);
    expect(fetchData.mock.calls.map(([options]) => options.queryKey[0])).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ query: expect.objectContaining({ time_or_interval_str: interval }) }),
            expect.objectContaining({
                query: expect.objectContaining({
                    surf_addr_str: expect.stringContaining(`${first}T00:00:00Z/${second}Z`),
                }),
            }),
        ]),
    );
    const saved = service.serializeState();
    service.removeSetting(TIME_INTERVAL_DASHBOARD_SETTING);
    await settle(map);
    expect(fenceTime.getValue()).toBe(commonInterval);
    expect(mapTime.getValue()).toBe(commonInterval);
    service.deserializeState(saved);
    await settle(fence);
    expect(mapTime.getValue()).toBe(`${first}T00:00:00Z/${second}Z`);
    expect(fenceTime.getValue()).toBe(`${first}T00:00:00/${second}`);
});

test("grid and seismic share only matching surveys and stop fetching when intervals are disjoint", async () => {
    const manager = createManager();
    const fetchData = vi.spyOn(ScopedQueryController.prototype, "fetchQuery").mockResolvedValue({
        fence_mesh_sections: [],
        fence_traces_b64arr: traces,
    });
    manager.deserializeState(
        managerState([
            sharedSetting("Mode", Setting.TIME_TYPE, TimeType.COMPUTED_INTERVAL),
            sharedSetting("Point", Setting.TIME_POINT, `${first}T00:00:00`),
            sharedSetting("Interval", Setting.TIME_INTERVAL),
            layerState(DataProviderType.INTERSECTION_REALIZATION_GRID, { intersection }),
            layerState(DataProviderType.INTERSECTION_SEISMIC, { intersection }),
        ]),
    );
    await settle(manager);
    const mode = findItem<SharedSetting<Setting.TIME_TYPE>>(manager, "Mode").getWrappedSetting();
    const point = findItem<SharedSetting<Setting.TIME_POINT>>(manager, "Point").getWrappedSetting();
    const range = findItem<SharedSetting<Setting.TIME_INTERVAL>>(manager, "Interval").getWrappedSetting();
    expect(mode.getValueConstraints()).toEqual([TimeType.TIME_POINT, TimeType.INTERVAL]);
    expect(mode.isValueValid()).toBe(false);
    expect(fetchData).not.toHaveBeenCalled();

    mode.setValue(TimeType.TIME_POINT);
    await settle(manager);
    expect(point.getValueConstraints()).toEqual([`${first}T00:00:00`]);
    expect(fetchData).toHaveBeenCalledTimes(2);
    expect(fetchData.mock.calls.map(([options]) => options.queryKey[0])).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ query: expect.objectContaining({ parameter_time_or_interval_str: first }) }),
            expect.objectContaining({ query: expect.objectContaining({ time_or_interval_str: first }) }),
        ]),
    );

    mode.setValue(TimeType.INTERVAL);
    await settle(manager);
    expect(range.getValue()).toBe(commonInterval);
    expect(fetchData).toHaveBeenCalledTimes(4);
    expect(fetchData.mock.calls.slice(2).map(([options]) => options.queryKey[0])).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                query: expect.objectContaining({ parameter_time_or_interval_str: "2018-01-01/2019-01-01" }),
            }),
            expect.objectContaining({ query: expect.objectContaining({ time_or_interval_str: commonInterval }) }),
        ]),
    );

    const grid = findProvider(manager, DataProviderType.INTERSECTION_REALIZATION_GRID);
    getProviderSetting(grid, Setting.ATTRIBUTE).setValue("SWAT");
    await settle(manager);
    expect(range.isValueValid()).toBe(false);
    expect(fetchData).toHaveBeenCalledTimes(4);
});

test("a smaller survey does not fetch out-of-range applied slices or apply pending coordinates", async () => {
    const manager = createManager();
    const fetchData = vi
        .spyOn(ScopedQueryController.prototype, "fetchQuery")
        .mockResolvedValue(Array(3).fill({ slice_traces_b64arr: traces }));
    const type = CustomDataProviderType.SEISMIC_SLICES;
    const applied = { value: [2, 0, 0], visible: [true, true, true], applied: true };
    manager.deserializeState(
        managerState([
            layerState(type, {
                [Setting.TIME_TYPE]: JSON.stringify(TimeType.TIME_POINT),
                [Setting.TIME_INTERVAL]: JSON.stringify(`${first}T00:00:00/${second}`),
                [Setting.SEISMIC_SLICES]: JSON.stringify(applied),
            }),
        ]),
    );
    await settle(manager);
    expect(fetchData).toHaveBeenCalledTimes(1);
    const layer = findProvider(manager, type);
    const slices = getProviderSetting(layer, Setting.SEISMIC_SLICES);
    const pending = { ...applied, value: [1, 0, 0], applied: false };
    slices.setValue(pending);
    await settle(manager);
    getProviderSetting(layer, Setting.TIME_TYPE).setValue(TimeType.INTERVAL);
    await settle(manager);
    expect(fetchData).toHaveBeenCalledTimes(1);
    slices.setValue({ ...pending, applied: true });
    await settle(manager);
    expect(fetchData).toHaveBeenCalledTimes(2);
    expect(fetchData.mock.calls[1][0].queryKey[0]).toMatchObject({
        query: { time_or_interval_str: interval, inline_number: 1 },
    });
});

test.each([DataProviderType.INTERSECTION_SEISMIC, CustomDataProviderType.SEISMIC_SLICES])(
    "%s uses the shared mode, original survey timestamp and matching cube geometry",
    async (dataProviderType) => {
        const fence = dataProviderType === DataProviderType.INTERSECTION_SEISMIC;
        const fetchData = vi
            .spyOn(ScopedQueryController.prototype, "fetchQuery")
            .mockResolvedValue(
                fence ? { fence_traces_b64arr: traces } : Array(3).fill({ slice_traces_b64arr: traces }),
            );
        const manager = createManager();
        const settings: Record<string, string> = { timeOrInterval: JSON.stringify(first) };
        if (fence) {
            settings.intersection = intersection;
        }
        manager.deserializeState(
            managerState([
                sharedSetting("Mode", Setting.TIME_TYPE, TimeType.TIME_POINT),
                sharedSetting("Date", Setting.TIME_OR_INTERVAL, first),
                layerState(dataProviderType, settings),
            ]),
        );
        await settle(manager);
        const layer = findProvider(manager, dataProviderType);
        const mode = findItem<SharedSetting<Setting.TIME_TYPE>>(manager, "Mode").getWrappedSetting();
        const point = getProviderSetting(layer, Setting.TIME_POINT);
        const range = getProviderSetting(layer, Setting.TIME_INTERVAL);
        expect(mode.getValueConstraints()).toEqual([TimeType.TIME_POINT, TimeType.INTERVAL]);
        expect(point.getValueConstraints()).toEqual([`${first}T00:00:00`, second]);
        expect(range.getAttributes().visible).toBe(false);
        expect(fetchData.mock.calls[0][0].queryKey[0]).toMatchObject({
            query: { time_or_interval_str: first, representation: SeismicRepresentation_api.MODELLED },
            ...(fence && { body: { polyline: { x_points: [0, 5, 10, 15, 20] } } }),
        });

        point.setValue(second);
        await settle(manager);
        expect(fetchData.mock.calls[1][0].queryKey[0]).toMatchObject({ query: { time_or_interval_str: second } });
        range.setValue(`${first}T00:00:00/${second}`);
        await settle(manager);
        expect(fetchData).toHaveBeenCalledTimes(2);
        mode.setValue(TimeType.INTERVAL);
        await settle(manager);
        expect(point.getAttributes().visible).toBe(false);
        expect(range.getValue()).toBe(`${first}T00:00:00/${second}`);
        expect(fetchData).toHaveBeenCalledTimes(3);
        expect(fetchData.mock.calls[2][0].queryKey[0]).toMatchObject({
            query: { time_or_interval_str: interval },
            ...(fence && { body: { polyline: { x_points: [0, 10, 20] } } }),
        });
        if (!fence) {
            expect(getProviderSetting(layer, Setting.SEISMIC_SLICES).getValueConstraints()[0]).toEqual([0, 1, 1]);
        }

        const restored = createManager();
        restored.deserializeState(manager.serializeState());
        await settle(restored);
        expect(fetchData).toHaveBeenCalledTimes(4);
        expect(fetchData.mock.calls[3][0].queryKey[0]).toMatchObject({ query: { time_or_interval_str: interval } });
    },
);
