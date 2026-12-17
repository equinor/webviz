import { Icon } from "@equinor/eds-core-react";
import { color_palette, grid_layer, settings, surface_layer, timeline, wellbore } from "@equinor/eds-icons";
import { Add, Panorama, SettingsApplications } from "@mui/icons-material";
import { useAtom } from "jotai";

import type { WorkbenchSession } from "@framework/WorkbenchSession";
import { useColorSet, type WorkbenchSettings } from "@framework/WorkbenchSettings";
import { Button } from "@lib/components/Button";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import type { ActionGroup } from "@modules/_shared/DataProviderFramework/Actions";
import { DataProviderRegistry } from "@modules/_shared/DataProviderFramework/dataProviders/DataProviderRegistry";
import { DataProviderType } from "@modules/_shared/DataProviderFramework/dataProviders/dataProviderTypes";
import type { GroupDelegate } from "@modules/_shared/DataProviderFramework/delegates/GroupDelegate";
import { GroupDelegateTopic } from "@modules/_shared/DataProviderFramework/delegates/GroupDelegate";
import { ContextBoundary } from "@modules/_shared/DataProviderFramework/framework/ContextBoundary/ContextBoundary";
import { DataProvider } from "@modules/_shared/DataProviderFramework/framework/DataProvider/DataProvider";
import type { DataProviderManager } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManager";
import { DataProviderManagerComponent } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManagerComponent";
import { Group } from "@modules/_shared/DataProviderFramework/framework/Group/Group";
import { SharedSetting } from "@modules/_shared/DataProviderFramework/framework/SharedSetting/SharedSetting";
import { GroupRegistry } from "@modules/_shared/DataProviderFramework/groups/GroupRegistry";
import { GroupType } from "@modules/_shared/DataProviderFramework/groups/groupTypes";
import type { Item, ItemGroup } from "@modules/_shared/DataProviderFramework/interfacesAndTypes/entities";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import { ViewportLayoutMenu } from "@modules/_shared/DataProviderFramework/ViewportLayoutMenu";
import { CustomDataProviderType } from "@modules/Intersection/DataProviderFramework/customDataProviderImplementations/dataProviderTypes";
import { MAX_INTERSECTION_VIEWS } from "@modules/Intersection/view/typesAndEnums";

import { preferredViewLayoutAtom } from "../atoms/baseAtoms";

export type DataProviderManagerWrapperProps = {
    dataProviderManager: DataProviderManager;
    workbenchSession: WorkbenchSession;
    workbenchSettings: WorkbenchSettings;
};

export function DataProviderManagerWrapper(props: DataProviderManagerWrapperProps) {
    const colorSet = useColorSet(props.workbenchSettings);

    const [preferredViewLayout, setPreferredViewLayout] = useAtom(preferredViewLayoutAtom);

    const groupDelegate = props.dataProviderManager.getGroupDelegate();
    usePublishSubscribeTopicValue(groupDelegate, GroupDelegateTopic.CHILDREN);

    function handleAddView(groupDelegate: GroupDelegate) {
        const viewCount = groupDelegate.getDescendantItems(
            (item) => item instanceof Group && item.getGroupType() === GroupType.INTERSECTION_VIEW,
        ).length;
        if (viewCount < MAX_INTERSECTION_VIEWS) {
            const view = GroupRegistry.makeGroup(
                GroupType.INTERSECTION_VIEW,
                props.dataProviderManager,
                colorSet.getNextColor(),
            );
            groupDelegate.appendChild(view);
        }
    }

    function handleAction(identifier: string, groupDelegate: GroupDelegate) {
        switch (identifier) {
            case "view": {
                handleAddView(groupDelegate);
                return;
            }
            case "context-boundary": {
                const ctxBoundary = new ContextBoundary("Context boundary", props.dataProviderManager);
                groupDelegate.prependChild(ctxBoundary);
                return;
            }
            case "color-scale":
                groupDelegate.appendChild(new SharedSetting(Setting.COLOR_SCALE, null, props.dataProviderManager));
                return;
            case "seismic-color-scale":
                groupDelegate.appendChild(
                    new SharedSetting(Setting.SEISMIC_COLOR_SCALE, null, props.dataProviderManager),
                );
                return;
            case "realization-surfaces":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        CustomDataProviderType.REALIZATION_SURFACES,
                        props.dataProviderManager,
                    ),
                );
                return;
            case "initial-fluid-contact-surfaces":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        CustomDataProviderType.INITIAL_FLUID_CONTACT_SURFACES,
                        props.dataProviderManager,
                    ),
                );
                return;
            case "surfaces-realizations-uncertainty":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        CustomDataProviderType.SURFACES_REALIZATIONS_UNCERTAINTY,
                        props.dataProviderManager,
                        "Surfaces Realizations Uncertainty",
                    ),
                );
                return;
            case "wellbore-picks":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        CustomDataProviderType.ENSEMBLE_WELLBORE_PICKS,
                        props.dataProviderManager,
                    ),
                );
                return;
            case "seismic":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        DataProviderType.INTERSECTION_SEISMIC,
                        props.dataProviderManager,
                        "Seismic",
                    ),
                );
                return;
            case "realization-grid":
                groupDelegate.prependChild(
                    DataProviderRegistry.makeDataProvider(
                        DataProviderType.INTERSECTION_WITH_WELLBORE_EXTENSION_REALIZATION_GRID,
                        props.dataProviderManager,
                        "Realization Grid",
                    ),
                );
                return;
            case "intersection-source":
                groupDelegate.appendChild(new SharedSetting(Setting.INTERSECTION, null, props.dataProviderManager));
                return;
            case "ensemble":
                groupDelegate.appendChild(new SharedSetting(Setting.ENSEMBLE, null, props.dataProviderManager));
                return;
            case "realization":
                groupDelegate.appendChild(new SharedSetting(Setting.REALIZATION, null, props.dataProviderManager));
                return;
            case "attribute":
                groupDelegate.appendChild(new SharedSetting(Setting.ATTRIBUTE, null, props.dataProviderManager));
                return;
            case "depth-attribute":
                groupDelegate.appendChild(new SharedSetting(Setting.DEPTH_ATTRIBUTE, null, props.dataProviderManager));
                return;
            case "time-type":
                groupDelegate.appendChild(new SharedSetting(Setting.TIME_TYPE, null, props.dataProviderManager));
                return;
            case "time-point":
                groupDelegate.appendChild(new SharedSetting(Setting.TIME_POINT, null, props.dataProviderManager));
                return;
            case "time-interval":
                groupDelegate.appendChild(new SharedSetting(Setting.TIME_INTERVAL, null, props.dataProviderManager));
                return;
            case "time-point-pair":
                groupDelegate.appendChild(new SharedSetting(Setting.TIME_POINT_PAIR, null, props.dataProviderManager));
                return;
        }
    }

    function checkIfItemMoveIsAllowed(item: Item, destinationItem: ItemGroup): boolean {
        const itemIsView = item instanceof Group && item.getGroupType() === GroupType.INTERSECTION_VIEW;
        const destinationIsView =
            destinationItem instanceof Group && destinationItem.getGroupType() === GroupType.INTERSECTION_VIEW;

        if (itemIsView && destinationIsView) {
            return false;
        }

        const destinationIsContextBoundaryWithViewAncestor =
            destinationItem instanceof ContextBoundary &&
            destinationItem
                .getGroupDelegate()
                .getAncestors(
                    (ancestor) => ancestor instanceof Group && ancestor.getGroupType() === GroupType.INTERSECTION_VIEW,
                ).length > 0;

        if (itemIsView && destinationIsContextBoundaryWithViewAncestor) {
            return false;
        }

        // If the item is CustomDataProviderType it can only be moved to a view or a context boundary in a view
        if (item instanceof DataProvider) {
            return destinationIsView || destinationIsContextBoundaryWithViewAncestor;
        }

        return true;
    }

    function makeActionsForGroup(group: ItemGroup): ActionGroup[] {
        const numViews = groupDelegate.getDescendantItems(
            (item) => item instanceof Group && item.getGroupType() === GroupType.INTERSECTION_VIEW,
        ).length;
        const isAtMax = numViews >= MAX_INTERSECTION_VIEWS;
        const hasViews = numViews > 0;

        if (group instanceof Group && group.getGroupType() === GroupType.INTERSECTION_VIEW) {
            return VIEW_ACTIONS;
        }
        if (!hasViews) {
            return [{ label: "Groups", children: [ENABLED_ADD_VIEW_ACTION, ADD_CONTEXT_BOUNDARY_ACTION] }];
        }

        const addViewAction = isAtMax ? DISABLED_ADD_VIEW_ACTION : ENABLED_ADD_VIEW_ACTION;
        if (group instanceof ContextBoundary) {
            return [{ label: "Groups", children: [addViewAction] }, SHARED_SETTINGS_ACTION_GROUP];
        }

        return [
            { label: "Groups", children: [addViewAction, ADD_CONTEXT_BOUNDARY_ACTION] },
            SHARED_SETTINGS_ACTION_GROUP,
        ];
    }

    return (
        <DataProviderManagerComponent
            title={"Views"}
            dataProviderManager={props.dataProviderManager}
            additionalHeaderComponents={
                <ViewportLayoutMenu value={preferredViewLayout} onValueChange={setPreferredViewLayout} />
            }
            groupActions={makeActionsForGroup}
            onAction={handleAction}
            isMoveAllowed={checkIfItemMoveIsAllowed}
            emptyContentPlaceholder={
                <Button tone="accent" onClick={() => handleAddView(groupDelegate)}>
                    <Add style={{ fontSize: 16 }} /> Add first view
                </Button>
            }
        />
    );
}

const ENABLED_ADD_VIEW_ACTION = {
    identifier: "view",
    icon: <Panorama fontSize="small" />,
    label: "View",
    description: "Visualize data along a trajectory or polyline",
};

// Add of view can be disabled at max-views — see makeActionsForGroup for the dynamic action.
const DISABLED_ADD_VIEW_ACTION = {
    ...ENABLED_ADD_VIEW_ACTION,
    disabled: true,
    disabledReason: `Maximum number of views (${MAX_INTERSECTION_VIEWS}) reached`,
};

const ADD_CONTEXT_BOUNDARY_ACTION = {
    identifier: "context-boundary",
    icon: <SettingsApplications fontSize="small" />,
    label: "Context Boundary",
    description: "Share settings between a set of items",
};

const SHARED_SETTINGS_CHILDREN = [
    {
        identifier: "intersection-source",
        icon: <Icon data={settings} size={16} />,
        label: "Intersection source",
    },
    {
        identifier: "ensemble",
        icon: <Icon data={settings} size={16} />,
        label: "Ensemble",
    },
    {
        identifier: "realization",
        icon: <Icon data={settings} size={16} />,
        label: "Realization",
    },
    {
        identifier: "attribute",
        icon: <Icon data={settings} size={16} />,
        label: "Attribute",
    },
    {
        identifier: "depth-attribute",
        icon: <Icon data={settings} size={16} />,
        label: "Depth Attribute",
    },
    {
        identifier: "time-type",
        icon: <Icon data={settings} size={16} />,
        label: "Time type",
    },
    {
        identifier: "time-point",
        icon: <Icon data={settings} size={16} />,
        label: "Time step",
    },
    {
        identifier: "time-interval",
        icon: <Icon data={settings} size={16} />,
        label: "Time interval",
    },
    {
        identifier: "time-point-pair",
        icon: <Icon data={settings} size={16} />,
        label: "Time steps (difference)",
    },
];

const SHARED_SETTINGS_ACTION_GROUP: ActionGroup = {
    label: "Shared Settings",
    children: SHARED_SETTINGS_CHILDREN,
};

// Intersection source is already a fixed view-level setting, so exclude it from view actions
const VIEW_SHARED_SETTINGS_ACTION_GROUP: ActionGroup = {
    label: "Shared Settings",
    children: SHARED_SETTINGS_CHILDREN.filter((c) => c.identifier !== "intersection-source"),
};

// View: Context Boundary + all data layers + Shared Settings + Utilities
const VIEW_ACTIONS: ActionGroup[] = [
    { label: "Groups", children: [ADD_CONTEXT_BOUNDARY_ACTION] },
    {
        label: "Intersections",
        children: [
            {
                label: "Seismic",
                children: [
                    {
                        identifier: "seismic",
                        icon: <Icon data={timeline} size={16} />,
                        label: "Seismic",
                    },
                ],
            },
            {
                label: "Grid",
                children: [
                    {
                        identifier: "realization-grid",
                        icon: <Icon data={grid_layer} size={16} />,
                        label: "Realization Grid",
                    },
                ],
            },
            {
                label: "Surfaces",
                children: [
                    {
                        identifier: "realization-surfaces",
                        icon: <Icon data={surface_layer} size={16} />,
                        label: "Realization Surfaces",
                    },
                    {
                        identifier: "initial-fluid-contact-surfaces",
                        icon: <Icon data={surface_layer} size={16} />,
                        label: "Initial Fluid Contact Surface",
                    },
                    {
                        identifier: "surfaces-realizations-uncertainty",
                        icon: <Icon data={surface_layer} size={16} />,
                        label: "Surfaces Realizations Uncertainty",
                    },
                ],
            },
            {
                label: "Wells",
                children: [
                    {
                        identifier: "wellbore-picks",
                        icon: <Icon data={wellbore} size={16} />,
                        label: "Wellbore Picks",
                    },
                ],
            },
        ],
    },
    VIEW_SHARED_SETTINGS_ACTION_GROUP,
    {
        label: "Utilities",
        children: [
            {
                identifier: "color-scale",
                icon: <Icon data={color_palette} size={16} />,
                label: "Color scale",
            },
            {
                identifier: "seismic-color-scale",
                icon: <Icon data={color_palette} size={16} />,
                label: "Seismic color scale",
            },
        ],
    },
];
