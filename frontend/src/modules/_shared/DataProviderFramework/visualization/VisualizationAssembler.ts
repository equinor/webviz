import type { Layer as DeckGlLayer } from "@deck.gl/core";
import type { IntersectionReferenceSystem } from "@equinor/esv-intersection";

import type { StatusMessage } from "@framework/ModuleInstanceStatusController";
import * as bbox from "@lib/utils/bbox";
import type { ColorScaleWithId } from "@modules/_shared/components/ColorLegendsContainer/colorScaleWithId";
import type { EsvLayer } from "@modules/_shared/components/EsvIntersection";
import type { HighlightItem } from "@modules/_shared/components/EsvIntersection/types";
import type { TemplatePlot } from "@modules/_shared/types/wellLogTemplates";
import type { WellPickDataCollection } from "@modules/_shared/types/wellpicks";

import type { GroupDelegate } from "../delegates/GroupDelegate";
import { DataProvider, DataProviderStatus } from "../framework/DataProvider/DataProvider";
import type { DataProviderManager } from "../framework/DataProviderManager/DataProviderManager";
import { DeltaSurface } from "../framework/DeltaSurface/DeltaSurface";
import { Group } from "../framework/Group/Group";
import type { GroupType } from "../groups/groupTypes";
import type { CustomDataProviderImplementation } from "../interfacesAndTypes/customDataProviderImplementation";
import type {
    CustomGroupImplementation,
    CustomGroupImplementationWithSettings,
} from "../interfacesAndTypes/customGroupImplementation";
import { instanceofItemGroup } from "../interfacesAndTypes/entities";
import type { StoredData } from "../interfacesAndTypes/sharedTypes";
import type { SettingsKeysFromTuple } from "../interfacesAndTypes/utils";
import type { Settings } from "../settings/settingsDefinitions";

import { makeTransformerArgs } from "./makeTransformerArgs";
import { type HoverVisualizationFunctions, mergeHoverVisualizationFunctions } from "./mergeHoverVisualizationFunctions";
import { ProviderMemoStore } from "./ProviderMemoStore";
import { type DataProviderObjects, ProviderObjectsCache } from "./ProviderObjectsCache";
import {
    type DataProviderTransformers,
    type GroupCustomPropsCollector,
    type TransformerArgs,
    TransformerRegistry,
} from "./TransformerRegistry";

// Re-exported, as modules import everything for assembling visualizations from here
export type { HoverVisualizationFunction, HoverVisualizationFunctions } from "./mergeHoverVisualizationFunctions";
export type {
    AnnotationsTransformer,
    BoundingBoxTransformer,
    DataProviderTransformers,
    GroupCustomPropsCollector,
    GroupPropsCollectorArgs,
    HoverVisualizationTransformer,
    ReduceAccumulatedDataFunction,
    TransformerArgs,
    VisualizationTransformer,
} from "./TransformerRegistry";

export enum VisualizationItemType {
    DATA_PROVIDER_VISUALIZATION = "data-provider-visualization",
    GROUP = "group",
}

export enum VisualizationTarget {
    DECK_GL = "deck_gl",
    ESV = "esv",
    WSC_WELL_LOG = "wsc_well_log",
}

export interface EsvLayerItemsMaker {
    makeLayerItems: (intersectionReferenceSystem: IntersectionReferenceSystem | null, order: number) => EsvLayer[];
}

export type DataProviderVisualizationTargetTypes = {
    [VisualizationTarget.DECK_GL]: DeckGlLayer<any>;
    [VisualizationTarget.ESV]: EsvLayerItemsMaker;
    [VisualizationTarget.WSC_WELL_LOG]: TemplatePlot | WellPickDataCollection;
};

export type DataProviderHoverVisualizationTargetTypes = {
    [VisualizationTarget.DECK_GL]: DeckGlLayer<any>;
    [VisualizationTarget.ESV]: HighlightItem;
    [VisualizationTarget.WSC_WELL_LOG]: null;
};

export type DataProviderVisualization<
    TTarget extends VisualizationTarget,
    TVisualization extends DataProviderVisualizationTargetTypes[TTarget] =
        DataProviderVisualizationTargetTypes[TTarget],
> = {
    itemType: VisualizationItemType.DATA_PROVIDER_VISUALIZATION;
    id: string;
    name: string;
    type: string;
    visualization: TVisualization;
};

export type VisualizationGroupMetadata<TGroupType extends GroupType> = {
    itemType: VisualizationItemType.GROUP;
    id: string;
    groupType: TGroupType | null;
    color: string | null;
    name: string;
};

/** A dashboard value that isn't available for a data provider, with the label of the dashboard setting */
export type DashboardSettingMessage = { dashboardSettingLabel: string; message: string };

export type VisualizationGroup<
    TTarget extends VisualizationTarget,
    TCustomGroupProps extends CustomGroupPropsMap = Record<GroupType, never>,
    TAccumulatedData extends Record<string, any> = Record<string, never>,
    TGroupType extends GroupType = GroupType,
> = VisualizationGroupMetadata<TGroupType> & {
    children: (VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData> | DataProviderVisualization<TTarget>)[];
    annotations: Annotation[];
    aggregatedErrorMessages: (StatusMessage | string)[];
    aggregatedWarningMessages: (StatusMessage | string)[];
    aggregatedActionRequiredMessages: (StatusMessage | string)[];
    aggregatedDashboardSettingMessages: DashboardSettingMessage[];
    allItemIds: Set<string>;
    combinedBoundingBox: bbox.BBox | null;
    numLoadingDataProviders: number;
    numDataProviders: number;
    // While a state is being restored, the product may not reflect it yet - e.g. it can still be the one made from the
    // empty tree before, as products are only made anew once restoring has finished
    isRestoringState: boolean;
    accumulatedData: TAccumulatedData;
    hoverVisualizationFunctions: HoverVisualizationFunctions<TTarget>;
    customProps: TCustomGroupProps[TGroupType];
};

/*
 * Whether the data of a product (or a group in it) is still on its way - use this rather than numLoadingDataProviders
 * alone, which is 0 for a product made before a state started to be restored.
 */
export function isVisualizationLoading(
    group: Pick<VisualizationGroup<any>, "numLoadingDataProviders" | "isRestoringState">,
): boolean {
    return group.isRestoringState || group.numLoadingDataProviders > 0;
}

export type Annotation = ColorScaleWithId; // Add more possible annotation types here, e.g. ColorSets etc.

export type AssemblerProduct<
    TTarget extends VisualizationTarget,
    TCustomGroupProps extends CustomGroupPropsMap = Record<GroupType, never>,
    TAccumulatedData extends Record<string, any> = Record<string, never>,
> = Omit<VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData>, keyof VisualizationGroupMetadata<any>>;

export type CustomGroupPropsMap = Partial<Record<GroupType, Record<string, any>>>;

export type VisualizationAssemblerMakeOptions<
    TInjectedData extends Record<string, any>,
    TAccumulatedData extends Record<string, any>,
> = {
    injectedData?: TInjectedData;
    initialAccumulatedData?: TAccumulatedData;
};

// The providers of the levels above a group, split by whether they come before or after the group in the tree, so that
// they keep their place among the group's own providers
type InheritedDataProviders = {
    before: DataProvider<any, any, any>[];
    after: DataProvider<any, any, any>[];
};

type CollectedGroup = {
    group: Group<any>;
    numDataProvidersBefore: number;
};

export class VisualizationAssembler<
    TTarget extends VisualizationTarget,
    TCustomGroupProps extends CustomGroupPropsMap = Record<GroupType, never>,
    TInjectedData extends Record<string, any> = Record<string, never>,
    TAccumulatedData extends Record<string, any> = Record<string, never>,
> {
    private _transformerRegistry = new TransformerRegistry<
        TTarget,
        TCustomGroupProps,
        TInjectedData,
        TAccumulatedData
    >();
    private _providerObjectsCache = new ProviderObjectsCache<TTarget, TInjectedData>();
    // Kept apart from the cache, as memoized values are meant to outlive changes to the provider
    private _providerMemoStore = new ProviderMemoStore();

    registerDataProviderTransformers<
        TSettings extends Settings,
        TData,
        TStoredData extends StoredData = Record<string, never>,
    >(
        dataProviderName: string,
        // Not used at runtime - only passed so that the provider's settings, data and stored data types are inferred
        // for the transformers
        dataProviderCtor: {
            new (...params: any[]): CustomDataProviderImplementation<TSettings, TData, TStoredData>;
        },
        transformers: DataProviderTransformers<TSettings, TData, TTarget, TStoredData, TInjectedData, TAccumulatedData>,
    ): void {
        this._transformerRegistry.registerDataProviderTransformers(dataProviderName, transformers);
    }

    registerGroupCustomPropsCollector<TSettings extends Settings, TGroupType extends keyof TCustomGroupProps>(
        groupName: TGroupType,
        // Not used at runtime - only passed so that the group's settings types are inferred for the collector
        groupCtor: {
            new (...params: any[]): CustomGroupImplementation | CustomGroupImplementationWithSettings<TSettings>;
        },
        collector: GroupCustomPropsCollector<TSettings, TGroupType, TCustomGroupProps>,
    ): void {
        this._transformerRegistry.registerGroupCustomPropsCollector(groupName, collector);
    }

    make(
        dataProviderManager: DataProviderManager,
        options?: VisualizationAssemblerMakeOptions<TInjectedData, TAccumulatedData>,
    ): AssemblerProduct<TTarget, TCustomGroupProps, TAccumulatedData> {
        return this.makeRecursively(
            dataProviderManager.getGroupDelegate(),
            { before: [], after: [] },
            options?.initialAccumulatedData ?? ({} as TAccumulatedData),
            dataProviderManager.isDeserializing(),
            options?.injectedData,
        );
    }

    private collectAllIdsRecursively(groupDelegate: GroupDelegate, allItemIds: Set<string>): void {
        for (const child of groupDelegate.getChildren()) {
            allItemIds.add(child.getItemDelegate().getId());
            if (instanceofItemGroup(child)) {
                this.collectAllIdsRecursively(child.getGroupDelegate(), allItemIds);
            }
        }
    }

    /*
     * Collects the groups and data providers on the level of the given group delegate. Context boundaries only scope
     * settings, so their items are collected as if they were on the level of the boundary itself - e.g. a provider in a
     * boundary is passed down into the views next to it, just like a provider outside of it.
     */
    private collectLevelItemsRecursively(
        groupDelegate: GroupDelegate,
        allItemIds: Set<string>,
        aggregatedErrorMessages: (StatusMessage | string)[],
        groups: CollectedGroup[],
        dataProviders: DataProvider<any, any, any>[],
    ): void {
        for (const child of groupDelegate.getChildren()) {
            // Register item id
            allItemIds.add(child.getItemDelegate().getId());

            if (!child.getItemDelegate().isVisible()) {
                // Even though the item is hidden, recurse into groups to collect all descendant IDs.
                // Downstream code needs to distinguish between a hidden item and a deleted one.
                if (instanceofItemGroup(child)) {
                    this.collectAllIdsRecursively(child.getGroupDelegate(), allItemIds);
                }
                continue;
            }

            // Skip items with deserialization errors, but count the errors for error badge and opening all descendants with errors functionality
            if (child.getItemDelegate().getDeserializationErrors().length) {
                // Include the name of the item with deserialization errors in the error messages
                aggregatedErrorMessages.push(
                    `${child.getItemDelegate().getName()}: ${child.getItemDelegate().getDeserializationErrors().join(", ")}`,
                );
                continue;
            }

            // Skip DeltaSurface for now
            if (child instanceof DeltaSurface) {
                continue;
            }

            if (child instanceof Group) {
                groups.push({ group: child, numDataProvidersBefore: dataProviders.length });
            } else if (instanceofItemGroup(child)) {
                this.collectLevelItemsRecursively(
                    child.getGroupDelegate(),
                    allItemIds,
                    aggregatedErrorMessages,
                    groups,
                    dataProviders,
                );
            } else if (child instanceof DataProvider) {
                dataProviders.push(child);
            }
        }
    }

    private makeRecursively(
        groupDelegate: GroupDelegate,
        inheritedDataProviders: InheritedDataProviders,
        accumulatedData: TAccumulatedData,
        isRestoringState: boolean,
        injectedData?: TInjectedData,
    ): VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData> {
        const children: (
            | VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData>
            | DataProviderVisualization<TTarget>
        )[] = [];
        const annotations: Annotation[] = [];
        const aggregatedErrorMessages: (StatusMessage | string)[] = [];
        const aggregatedWarningMessages: (StatusMessage | string)[] = [];
        const aggregatedActionRequiredMessages: (StatusMessage | string)[] = [];
        const aggregatedDashboardSettingMessages: DashboardSettingMessage[] = [];
        const allItemIds = new Set<string>();
        let hoverVisualizationFunctions: HoverVisualizationFunctions<TTarget> = {};
        let numLoadingDataProviders = 0;
        let numDataProviders = 0;
        let combinedBoundingBox: bbox.BBox | null = null;

        const groups: CollectedGroup[] = [];
        const dataProviders: DataProvider<any, any, any>[] = [];

        const maybeApplyBoundingBox = (boundingBox: bbox.BBox | null) => {
            if (boundingBox) {
                combinedBoundingBox =
                    combinedBoundingBox === null ? boundingBox : bbox.combine(boundingBox, combinedBoundingBox);
            }
        };

        this.collectLevelItemsRecursively(groupDelegate, allItemIds, aggregatedErrorMessages, groups, dataProviders);

        for (const { group, numDataProvidersBefore } of groups) {
            const product = this.makeRecursively(
                group.getGroupDelegate(),
                {
                    before: [...inheritedDataProviders.before, ...dataProviders.slice(0, numDataProvidersBefore)],
                    after: [...dataProviders.slice(numDataProvidersBefore), ...inheritedDataProviders.after],
                },
                accumulatedData,
                isRestoringState,
                injectedData,
            );

            accumulatedData = product.accumulatedData;
            aggregatedErrorMessages.push(...product.aggregatedErrorMessages);
            aggregatedWarningMessages.push(...product.aggregatedWarningMessages);
            aggregatedActionRequiredMessages.push(...product.aggregatedActionRequiredMessages);
            aggregatedDashboardSettingMessages.push(...product.aggregatedDashboardSettingMessages);

            // Add all descendant item ids of the group to the set of all item ids
            for (const id of product.allItemIds) {
                allItemIds.add(id);
            }

            hoverVisualizationFunctions = mergeHoverVisualizationFunctions(
                hoverVisualizationFunctions,
                product.hoverVisualizationFunctions,
            );
            numLoadingDataProviders += product.numLoadingDataProviders;
            numDataProviders += product.numDataProviders;
            maybeApplyBoundingBox(product.combinedBoundingBox);

            children.push(this.makeGroup(group, product));
        }

        for (const child of [...inheritedDataProviders.before, ...dataProviders, ...inheritedDataProviders.after]) {
            numDataProviders++;

            // IDLE as well - a provider that hasn't started loading yet has no current data either
            if (child.getStatus() === DataProviderStatus.LOADING || child.getStatus() === DataProviderStatus.IDLE) {
                numLoadingDataProviders++;
            }

            if (
                child.getStatus() === DataProviderStatus.INVALID_SETTINGS ||
                child.getStatus() === DataProviderStatus.DASHBOARD_SETTING_UNAVAILABLE
            ) {
                const settings = child.getSettingsContextDelegate();
                const allInvalidSettings = settings.getInvalidSettings();
                const invalidSettings = settings.getInvalidSettings({
                    excludeDashboardControlled: true,
                    excludeBlocked: true,
                });
                const unavailableDashboardSettings = settings.getUnavailableDashboardSettingDetails();
                const name = child.getItemDelegate().getName();
                if (invalidSettings.length > 0 || allInvalidSettings.length === 0) {
                    const details = invalidSettings.length > 0 ? `: invalid ${invalidSettings.join(", ")}` : "";
                    aggregatedActionRequiredMessages.push(`${name}${details}`);
                }
                for (const { settingLabel, dashboardSettingLabel } of unavailableDashboardSettings) {
                    aggregatedDashboardSettingMessages.push({
                        dashboardSettingLabel,
                        message: `${name}: dashboard setting unavailable: ${settingLabel}`,
                    });
                }
                continue;
            }

            if (child.getStatus() === DataProviderStatus.ERROR) {
                const error = child.getError();
                if (error) {
                    aggregatedErrorMessages.push(error);
                }
                continue;
            }

            if (child.getData() === null) {
                continue;
            }

            // Warnings reported while fetching the data, e.g. warnings sent by the back-end together with the data
            aggregatedWarningMessages.push(...child.getWarningMessages());

            const transformers = this._transformerRegistry.getDataProviderTransformers(child.getType());
            const transformerArgs = makeTransformerArgs(child, injectedData, this._providerMemoStore);
            const dataProviderObjects = this.makeDataProviderObjects(
                child,
                transformers,
                transformerArgs,
                injectedData,
            );

            if (!dataProviderObjects.visualization) {
                continue;
            }

            maybeApplyBoundingBox(dataProviderObjects.boundingBox);
            children.push(dataProviderObjects.visualization);
            annotations.push(...dataProviderObjects.annotations);
            hoverVisualizationFunctions = mergeHoverVisualizationFunctions(
                hoverVisualizationFunctions,
                dataProviderObjects.hoverVisualizationFunctions,
            );
            // Always reduced anew, as the result depends on the accumulated data passed in, which changes with the
            // providers before this one
            accumulatedData = transformers.reduceAccumulatedData?.(accumulatedData, transformerArgs) ?? accumulatedData;
        }

        return {
            itemType: VisualizationItemType.GROUP,
            id: "",
            color: null,
            name: "",
            groupType: null,
            children,
            aggregatedErrorMessages,
            aggregatedWarningMessages,
            aggregatedActionRequiredMessages,
            aggregatedDashboardSettingMessages,
            allItemIds,
            combinedBoundingBox,
            annotations,
            numLoadingDataProviders,
            numDataProviders,
            isRestoringState,
            accumulatedData,
            hoverVisualizationFunctions,
            customProps: {} as TCustomGroupProps,
        };
    }

    private makeDataProviderObjects(
        dataProvider: DataProvider<any, any, any>,
        transformers: DataProviderTransformers<any, any, TTarget, any, TInjectedData, TAccumulatedData>,
        transformerArgs: TransformerArgs<any, any, any, TInjectedData>,
        injectedData: TInjectedData | undefined,
    ): DataProviderObjects<TTarget> {
        const cached = this._providerObjectsCache.get(dataProvider, injectedData);
        if (cached) {
            return cached;
        }

        const visualization = transformers.transformToVisualization(transformerArgs);
        const objects: DataProviderObjects<TTarget> = {
            visualization: visualization
                ? {
                      itemType: VisualizationItemType.DATA_PROVIDER_VISUALIZATION,
                      id: dataProvider.getItemDelegate().getId(),
                      name: dataProvider.getItemDelegate().getName(),
                      type: dataProvider.getType(),
                      visualization,
                  }
                : null,
            hoverVisualizationFunctions: transformers.transformToHoverVisualization?.(transformerArgs) ?? {},
            annotations: transformers.transformToAnnotations?.(transformerArgs) ?? [],
            boundingBox: transformers.transformToBoundingBox?.(transformerArgs) ?? null,
        };

        this._providerObjectsCache.set(dataProvider, injectedData, objects);
        return objects;
    }

    private makeGroup<
        TSettings extends Settings,
        TSettingKey extends SettingsKeysFromTuple<TSettings> = SettingsKeysFromTuple<TSettings>,
    >(
        group: Group<TSettings>,
        product: VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData, GroupType>,
    ): VisualizationGroup<TTarget, TCustomGroupProps, TAccumulatedData> {
        const func = this._transformerRegistry.getGroupCustomPropsCollector(group.getGroupType());

        return {
            itemType: VisualizationItemType.GROUP,
            id: group.getItemDelegate().getId(),
            color: group.getGroupDelegate().getColor(),
            name: group.getItemDelegate().getName(),
            groupType: group.getGroupType(),
            children: product.children,
            annotations: product.annotations,
            aggregatedErrorMessages: product.aggregatedErrorMessages,
            aggregatedWarningMessages: product.aggregatedWarningMessages,
            aggregatedActionRequiredMessages: product.aggregatedActionRequiredMessages,
            aggregatedDashboardSettingMessages: product.aggregatedDashboardSettingMessages,
            allItemIds: product.allItemIds,
            combinedBoundingBox: product.combinedBoundingBox,
            numLoadingDataProviders: product.numLoadingDataProviders,
            numDataProviders: product.numDataProviders,
            isRestoringState: product.isRestoringState,
            accumulatedData: product.accumulatedData,
            hoverVisualizationFunctions: product.hoverVisualizationFunctions,
            customProps:
                func?.({
                    id: group.getItemDelegate().getId(),
                    name: group.getItemDelegate().getName(),
                    getSetting: <TKey extends TSettingKey>(setting: TKey) =>
                        group.getSharedSettingsDelegate()?.getWrappedSettings()[setting].getValue() ?? null,
                }) ?? ({} as TCustomGroupProps),
        };
    }
}
