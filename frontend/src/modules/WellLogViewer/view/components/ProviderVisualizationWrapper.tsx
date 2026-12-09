import React from "react";

import { CircularProgress } from "@mui/material";
import type { WellLogSet } from "@webviz/well-log-viewer/dist/components/WellLogTypes";
import type { WellPickProps } from "@webviz/well-log-viewer/dist/components/WellLogView";
import type { ColormapFunction } from "@webviz/well-log-viewer/dist/utils/color-function";

import type { WellboreTrajectory_api } from "@api";
import { useStatusWriter } from "@framework/StatusWriter";
import type { DataProviderManager } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManager";
import { isVisualizationLoading } from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";
import type { Template, TemplatePlot, TemplateTrack } from "@modules/_shared/types/wellLogTemplates";
import { getUniqueCurveNameForPlotConfig } from "@modules/_shared/utils/wellLog";
import { MAIN_AXIS_CURVE } from "@modules/WellLogViewer/constants";
import { CustomDataProviderType } from "@modules/WellLogViewer/DataProviderFramework/dataProviderTypes";
import type { DiffVisualizationGroup } from "@modules/WellLogViewer/DataProviderFramework/visualizations/plots";
import {
    COLOR_MAP_ACC_KEY,
    DATA_ACC_KEY,
    DUPLICATE_NAMES_ACC_KEY,
    isDiffPlotGroup,
    isPlotVisualization,
} from "@modules/WellLogViewer/DataProviderFramework/visualizations/plots";
import {
    type TrackVisualizationGroup,
    isTrackGroup,
} from "@modules/WellLogViewer/DataProviderFramework/visualizations/tracks";
import { isWellPickVisualization } from "@modules/WellLogViewer/DataProviderFramework/visualizations/wellpicks";
import type { WellLogFactoryProduct } from "@modules/WellLogViewer/hooks/useLogViewerVisualizationProduct";
import { useLogViewerVisualizationProduct } from "@modules/WellLogViewer/hooks/useLogViewerVisualizationProduct";
import { createLogViewerWellPicks, createWellLogSets } from "@modules/WellLogViewer/utils/queryDataTransform";

import type { SubsurfaceLogViewerWrapperProps } from "./SubsurfaceLogViewerWrapper";
import { SubsurfaceLogViewerWrapper } from "./SubsurfaceLogViewerWrapper";

export type LogViewerProps = {
    padData: boolean;
    horizontal: boolean;
};

function getProvidedPlots(
    trackGroup: TrackVisualizationGroup | DiffVisualizationGroup,
    duplicatedCurveNames: Set<string>,
) {
    const plots: TemplatePlot[] = [];

    for (const child of trackGroup.children) {
        if (isPlotVisualization(child)) {
            const template = child.visualization;

            plots.push({
                ...template,
                // ! Map each plot to ensure a name that points to the correct curve
                name: getUniqueCurveNameForPlotConfig(template, duplicatedCurveNames),
            });
        } else if (isDiffPlotGroup(child)) {
            // ! Workaround: the VisualizationAssembler passes a group's sibling providers down into its child groups
            // ! (intended for views in the 2D/3D viewers, where providers outside a view are shown in every view). A
            // ! line or area plot next to this group in the track therefore also ends up among the group's children,
            // ! next to its own two curves, and would be paired up as one of them. Only the DIFF_PLOT children are
            // ! the group's own curves - DIFF_PLOT providers are only allowed inside a differential plot group, so they
            // ! are never inherited. The inherited plots are drawn from their own place in the track.
            // !
            // ! A differential plot is one plot made from two curves, and a group is only used for it because a
            // ! provider can't have two settings of the same type (two curves, two colors). The intended
            // ! implementation is a delta group: a framework item with two fixed child slots that combines its
            // ! children into one visualization and receives no inherited providers - the same concept DeltaSurface
            // ! is meant to implement. Once that exists, the differential plot should become one, and this filter
            // ! should be removed.
            const ownCurves = child.children.filter(
                (grandChild) => isPlotVisualization(grandChild) && grandChild.type === CustomDataProviderType.DIFF_PLOT,
            );
            const [primaryPlot, secondaryPlot] = getProvidedPlots(
                { ...child, children: ownCurves },
                duplicatedCurveNames,
            );

            if (primaryPlot && secondaryPlot) {
                plots.push({
                    ...primaryPlot,
                    name: getUniqueCurveNameForPlotConfig(primaryPlot, duplicatedCurveNames),
                    name2: getUniqueCurveNameForPlotConfig(secondaryPlot, duplicatedCurveNames),
                    logName2: secondaryPlot.logName,
                    color2: secondaryPlot.color,

                    // Over/under colors. For now, we just use the curve's own color.
                    // TODO: Make this based on a dedicated setting
                    fill: primaryPlot.color,
                    fill2: secondaryPlot.color,
                });
            }
        }
    }

    return plots;
}

function createWellLogTemplateFromProduct(factoryProduct: WellLogFactoryProduct | null): Template {
    const tracks: TemplateTrack[] = [];
    const accData = factoryProduct?.accumulatedData;

    const duplicatedCurveNames = accData?.[DUPLICATE_NAMES_ACC_KEY] || new Set();

    for (const child of factoryProduct?.children ?? []) {
        if (!isTrackGroup(child)) continue;

        const templatePlots = getProvidedPlots(child, duplicatedCurveNames);
        const templateProps = child.customProps;

        tracks.push({
            ...templateProps,
            id: templateProps?.id ?? "-1",
            plots: templatePlots,
        });
    }

    return {
        // AFAIK, this name is not shown anywhere
        name: "Well log viewer",
        scale: { primary: MAIN_AXIS_CURVE.name, allowSecondary: true },
        tracks,
    };
}

function createWellLogJsonFromProduct(
    factoryProduct: WellLogFactoryProduct | null,
    wellPickProps: WellPickProps | undefined,
    wellboreTrajectory: WellboreTrajectory_api,
    limitDomainToData?: boolean,
): WellLogSet[] {
    if (!factoryProduct) return [];

    const accData = factoryProduct.accumulatedData;
    const curveData = accData[DATA_ACC_KEY] ?? [];
    const duplicatedCurveNames = accData[DUPLICATE_NAMES_ACC_KEY] ?? new Set();

    return createWellLogSets(curveData, wellboreTrajectory, wellPickProps, duplicatedCurveNames, !limitDomainToData);
}

function createWellPickPropFromProduct(factoryProduct: WellLogFactoryProduct | null): WellPickProps | undefined {
    if (!factoryProduct) return undefined;

    const wellPickProviders = factoryProduct.children.filter(isWellPickVisualization);
    const wellPickCollections = wellPickProviders.map((wpp) => wpp.visualization);

    return createLogViewerWellPicks(wellPickCollections) ?? undefined;
}

function createColorMapDefsFromProduct(factoryProduct: WellLogFactoryProduct | null): ColormapFunction[] {
    if (!factoryProduct) return [];

    const accData = factoryProduct.accumulatedData;
    const colorMapFuncDefs = accData[COLOR_MAP_ACC_KEY] ?? [];

    return colorMapFuncDefs;
}

export type ProviderVisualizationWrapperProps = {
    providerManager: DataProviderManager;
    trajectoryData: WellboreTrajectory_api;
    limitDomainToData: boolean;
} & Omit<SubsurfaceLogViewerWrapperProps, "wellLogSets" | "wellPicks" | "viewerTemplate">;

export function ProviderVisualizationWrapper(props: ProviderVisualizationWrapperProps): React.ReactNode {
    const { trajectoryData, limitDomainToData, providerManager, ...rest } = props;

    const factoryProduct = useLogViewerVisualizationProduct(providerManager);
    const dashboardStatusWriter = useStatusWriter(props.moduleProps.viewContext, { groupKey: ["dashboard-settings"] });
    for (const message of factoryProduct?.aggregatedDashboardSettingMessages ?? []) {
        dashboardStatusWriter.flagDashboardSettingUnavailable(message);
    }

    const colorMapFuncDefs = React.useMemo(() => createColorMapDefsFromProduct(factoryProduct), [factoryProduct]);
    const wellPicks = React.useMemo(() => createWellPickPropFromProduct(factoryProduct), [factoryProduct]);
    const template = React.useMemo(() => createWellLogTemplateFromProduct(factoryProduct), [factoryProduct]);

    const wellLogSets = React.useMemo(
        () => createWellLogJsonFromProduct(factoryProduct, wellPicks, trajectoryData, limitDomainToData),
        [factoryProduct, wellPicks, trajectoryData, limitDomainToData],
    );

    if (!factoryProduct || isVisualizationLoading(factoryProduct)) {
        return (
            <div className="z-elevated absolute flex h-full w-full items-center justify-center bg-white opacity-50">
                <CircularProgress />
            </div>
        );
    }

    return (
        <SubsurfaceLogViewerWrapper
            viewerTemplate={template}
            wellLogSets={wellLogSets}
            wellPicks={wellPicks}
            colorMapFunctions={colorMapFuncDefs}
            {...rest}
        />
    );
}
