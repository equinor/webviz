import React from "react";

import {
    accumulatePolylineIds,
    type AccumulatedData,
} from "@modules/3DViewer/DataProviderFramework/accumulators/polylineIdsAccumulator";
import { makeIntersectionRealizationGridBoundingBox } from "@modules/3DViewer/DataProviderFramework/boundingBoxes/makeIntersectionRealizationGridBoundingBox";
import { makeIntersectionSeismicBoundingBox } from "@modules/3DViewer/DataProviderFramework/boundingBoxes/makeIntersectionSeismicBoundingBox";
import { makeSeismicSlicesBoundingBox } from "@modules/3DViewer/DataProviderFramework/boundingBoxes/makeSeismicSlicesBoundingBox";
import { RealizationGridProvider } from "@modules/3DViewer/DataProviderFramework/customDataProviderImplementations/RealizationGridProvider";
import { CustomDataProviderType } from "@modules/3DViewer/DataProviderFramework/customDataProviderTypes";
import { makeDrilledWellTrajectoriesLayer3D } from "@modules/3DViewer/DataProviderFramework/visualization/makeDrilledWellTrajectoriesLayer3D";
import { makeIntersectionRealizationGridLayer } from "@modules/3DViewer/DataProviderFramework/visualization/makeIntersectionRealizationGridLayer";
import { makeIntersectionSeismicHoverVisualizationFunction } from "@modules/3DViewer/DataProviderFramework/visualization/makeIntersectionSeismicHoverVisualizationFunction";
import { makePlannedWellTrajectoriesLayer3D } from "@modules/3DViewer/DataProviderFramework/visualization/makePlannedWellTrajectoriesLayer3D";
import { makeSeismicIntersectionMeshLayer } from "@modules/3DViewer/DataProviderFramework/visualization/makeSeismicIntersectionMeshLayer";
import { makeSeismicSlicesLayer } from "@modules/3DViewer/DataProviderFramework/visualization/makeSeismicSlicesLayer";
import { makeWellTrajectoriesHoverVisualizationFunctions } from "@modules/3DViewer/DataProviderFramework/visualization/makeWellTrajectoriesHoverVisualizationFunctions";
import {
    DpfSubsurfaceViewerWrapper,
    type DpfSubsurfaceViewerWrapperProps,
} from "@modules/_shared/components/SubsurfaceViewer/DpfSubsurfaceViewerWrapper";
import { DataProviderType } from "@modules/_shared/DataProviderFramework/dataProviders/dataProviderTypes";
import { DrilledWellborePicksProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/DrilledWellborePicksProvider";
import { DrilledWellboreTrajectoriesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/DrilledWellboreTrajectoriesProvider";
import { FaultPolygonsProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/FaultPolygonsProvider";
import { IntersectionRealizationGridProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/IntersectionRealizationGridProvider";
import { PlannedWellboreTrajectoriesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/PlannedWellboreTrajectoriesProvider";
import { RealizationPolygonsProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/RealizationPolygonsProvider";
import { IntersectionSeismicProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/seismicProviders/IntersectionSeismicProvider";
import { SeismicSlicesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/seismicProviders/SeismicSlicesProvider";
import {
    DepthSurfaceProvider,
    type DepthSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/DepthSurfaceProvider";
import {
    InitialFluidContactSurfaceProvider,
    type InitialFluidContactSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/InitialFluidContactSurfaceProvider";
import type {
    SurfaceData,
    SurfaceStoredData,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/types";
import type { DataProviderManager } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManager";
import { useVisualizationAssemblerProduct } from "@modules/_shared/DataProviderFramework/hooks/useVisualizationProduct";
import { makeColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeColorScaleAnnotation";
import { makeDepthColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeDepthColorScaleAnnotation";
import { makeSeismicColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeSeismicColorScaleAnnotation";
import { makePolygonDataBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makePolygonDataBoundingBox";
import { makeRealizationGridBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makeRealizationGridBoundingBox";
import { makeSurfaceLayerBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makeSurfaceLayerBoundingBox";
import { makeDrilledWellborePicksBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/deckgl/boundingBoxes/makeDrilledWellborePicksBoundingBox";
import { makeWellTrajectoriesBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/deckgl/boundingBoxes/makeWellTrajectoriesBoundingBox";
import { makeDepthSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeDepthSurfaceLayer";
import { makeDrilledWellborePicksLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeDrilledWellborePicksLayer";
import { makeInitialFluidContactSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeInitialFluidContactSurfaceLayer";
import { makePolygonsLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makePolygonsLayer";
import { makeRealizationGridLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeRealizationGridLayer";
import type { VisualizationTarget } from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";
import { VisualizationAssembler } from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";

const VISUALIZATION_ASSEMBLER = new VisualizationAssembler<
    VisualizationTarget.DECK_GL,
    Record<string, never>,
    Record<string, never>,
    AccumulatedData
>();

VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<DepthSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.DEPTH_SURFACE,
    DepthSurfaceProvider,
    {
        transformToVisualization: makeDepthSurfaceLayer,
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeDepthColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<
    InitialFluidContactSurfaceSettings,
    SurfaceData,
    SurfaceStoredData
>(DataProviderType.INITIAL_FLUID_CONTACT_SURFACE, InitialFluidContactSurfaceProvider, {
    transformToVisualization: makeInitialFluidContactSurfaceLayer,
    transformToBoundingBox: makeSurfaceLayerBoundingBox,
    transformToAnnotations: makeDepthColorScaleAnnotation,
});
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(DataProviderType.FAULT_POLYGONS, FaultPolygonsProvider, {
    transformToVisualization: makePolygonsLayer,
    transformToBoundingBox: makePolygonDataBoundingBox,
});
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.REALIZATION_POLYGONS,
    RealizationPolygonsProvider,
    {
        transformToVisualization: makePolygonsLayer,
        transformToBoundingBox: makePolygonDataBoundingBox,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    CustomDataProviderType.REALIZATION_GRID_3D,
    RealizationGridProvider,
    {
        transformToVisualization: makeRealizationGridLayer,
        transformToBoundingBox: makeRealizationGridBoundingBox,
        transformToAnnotations: makeColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.DRILLED_WELLBORE_PICKS,
    DrilledWellborePicksProvider,
    {
        transformToVisualization: makeDrilledWellborePicksLayer,
        transformToBoundingBox: makeDrilledWellborePicksBoundingBox,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.DRILLED_WELL_TRAJECTORIES,
    DrilledWellboreTrajectoriesProvider,
    {
        transformToVisualization: makeDrilledWellTrajectoriesLayer3D,
        transformToBoundingBox: makeWellTrajectoriesBoundingBox,
        transformToHoverVisualization: makeWellTrajectoriesHoverVisualizationFunctions,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.PLANNED_WELL_TRAJECTORIES,
    PlannedWellboreTrajectoriesProvider,
    {
        transformToVisualization: makePlannedWellTrajectoriesLayer3D,
        transformToBoundingBox: makeWellTrajectoriesBoundingBox,
        transformToHoverVisualization: makeWellTrajectoriesHoverVisualizationFunctions,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(CustomDataProviderType.SEISMIC_SLICES, SeismicSlicesProvider, {
    transformToVisualization: makeSeismicSlicesLayer,
    transformToAnnotations: (args) => makeSeismicColorScaleAnnotation(args, 0),
    transformToBoundingBox: makeSeismicSlicesBoundingBox,
});
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.INTERSECTION_WITH_WELLBORE_EXTENSION_REALIZATION_GRID,
    IntersectionRealizationGridProvider,
    {
        transformToVisualization: makeIntersectionRealizationGridLayer,
        transformToAnnotations: makeColorScaleAnnotation,
        reduceAccumulatedData: accumulatePolylineIds,
        transformToBoundingBox: makeIntersectionRealizationGridBoundingBox,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.INTERSECTION_SEISMIC,
    IntersectionSeismicProvider,
    {
        transformToVisualization: makeSeismicIntersectionMeshLayer,
        transformToAnnotations: (args) => makeSeismicColorScaleAnnotation(args, 0),
        transformToBoundingBox: makeIntersectionSeismicBoundingBox,
        transformToHoverVisualization: makeIntersectionSeismicHoverVisualizationFunction,
    },
);

export type VisualizationAssemblerWrapperProps = Omit<
    DpfSubsurfaceViewerWrapperProps,
    "visualizationAssemblerProduct" | "visualizationMode"
> & {
    dataProviderManager: DataProviderManager;
};

export function VisualizationAssemblerWrapper(props: VisualizationAssemblerWrapperProps): React.ReactNode {
    const options = React.useMemo(() => {
        return {
            initialAccumulatedData: { polylineIds: [] },
        };
    }, []);

    const assemblerProduct = useVisualizationAssemblerProduct(
        props.dataProviderManager,
        VISUALIZATION_ASSEMBLER,
        options,
    );

    return (
        <DpfSubsurfaceViewerWrapper
            {...props}
            visualizationMode="3D"
            visualizationAssemblerProduct={assemblerProduct}
        />
    );
}
