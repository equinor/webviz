import React from "react";

import { Provider } from "jotai";

import { useActiveSession } from "@framework/internal/components/ActiveSessionBoundary";
import { ApplyInterfaceEffectsToView } from "@framework/internal/components/ApplyInterfaceEffects/applyInterfaceEffects";
import { useDashboard } from "@framework/internal/components/DashboardContext";
import { DebugProfiler } from "@framework/internal/components/DebugProfiler";
import { ErrorBoundary } from "@framework/internal/components/ErrorBoundary";
import { HydrateQueryClientAtom } from "@framework/internal/components/HydrateQueryClientAtom";
import { ImportStatus } from "@framework/Module";
import { ModuleSideContext } from "@framework/ModuleContext";
import type { ModuleInstance } from "@framework/ModuleInstance";
import {
    ModuleInstanceLifeCycleState,
    ModuleInstanceTopic,
    useModuleInstanceTopicValue,
} from "@framework/ModuleInstance";
import { StatusSource } from "@framework/ModuleInstanceStatusController";
import { type Workbench } from "@framework/Workbench";
import { Button } from "@lib/components/Button";
import { CircularProgress } from "@lib/components/CircularProgress";
import { Paragraph } from "@lib/components/Typography/compositions";

import { CrashView } from "./crashView";
import { StatusBanners } from "./statusBanners";

type ViewContentProps = {
    moduleInstance: ModuleInstance<any, any>;
    workbench: Workbench;
    statusIconRef: React.RefObject<HTMLSpanElement>;
    isViewVisible: boolean;
};

export const ViewContent = React.memo((props: ViewContentProps) => {
    const workbenchSession = useActiveSession();
    const { dashboard, isActive } = useDashboard();
    const importState = useModuleInstanceTopicValue(props.moduleInstance, ModuleInstanceTopic.IMPORT_STATUS);
    const moduleInstanceLifeCycleState = useModuleInstanceTopicValue(
        props.moduleInstance,
        ModuleInstanceTopic.LIFECYCLE_STATE,
    );
    const moduleInstanceViewStateInvalid = useModuleInstanceTopicValue(
        props.moduleInstance,
        ModuleInstanceTopic.HAS_INVALID_PERSISTED_VIEW,
    );

    const handleModuleInstanceReload = React.useCallback(
        function handleModuleInstanceReload() {
            props.moduleInstance.reset();
        },
        [props.moduleInstance],
    );

    const viewContext = React.useMemo(
        function makeViewContext() {
            return new ModuleSideContext(props.moduleInstance, "view");
        },
        [props.moduleInstance],
    );

    function makeStateRelatedContent(): React.ReactNode {
        if (importState === ImportStatus.NotImported) {
            return (
                <Paragraph size="md" tone="warning">
                    Module not imported. Please check the spelling when registering and initializing the module.
                </Paragraph>
            );
        }

        if (importState === ImportStatus.Importing) {
            return (
                <>
                    <CircularProgress size={32} />
                    <Paragraph size="md">Importing...</Paragraph>
                </>
            );
        }

        if (!props.moduleInstance.isInitialized()) {
            return (
                <>
                    <CircularProgress size={32} />
                    <Paragraph size="md">Initializing...</Paragraph>
                </>
            );
        }

        if (importState === ImportStatus.Failed) {
            return (
                <Paragraph size="md" tone="warning">
                    Module could not be imported. Please check the spelling when registering and initializing the
                    module.
                </Paragraph>
            );
        }

        if (
            moduleInstanceLifeCycleState === ModuleInstanceLifeCycleState.INITIALIZING ||
            moduleInstanceLifeCycleState === ModuleInstanceLifeCycleState.RESETTING
        ) {
            const text =
                moduleInstanceLifeCycleState === ModuleInstanceLifeCycleState.INITIALIZING
                    ? "Initializing..."
                    : "Resetting...";
            return (
                <>
                    <CircularProgress size={32} />
                    <Paragraph size="md">{text}</Paragraph>
                </>
            );
        }

        return null;
    }

    const stateRelatedContent = makeStateRelatedContent();
    if (stateRelatedContent) {
        return (
            <div className="gap-y-xs flex h-full w-full flex-col items-center justify-center">
                {stateRelatedContent}
            </div>
        );
    }

    if (moduleInstanceViewStateInvalid) {
        return (
            <div className="gap-y-xs px-xs py-xs flex h-full w-full flex-col items-center justify-center">
                <Paragraph size="sm" tone="warning" layoutClassName="mx-2xs my-2xs text-center max-w-96">
                    The saved view state for this module is invalid and could not be applied. It has most likely been
                    outdated by a module update. You can reset the module to its default view to continue using it.
                </Paragraph>
                <Button onClick={() => props.moduleInstance.resetInvalidPersistedFlags()} size="small">
                    Reset module
                </Button>
            </div>
        );
    }

    if (moduleInstanceLifeCycleState === ModuleInstanceLifeCycleState.ERROR) {
        const errorObject = props.moduleInstance.getFatalError();
        if (errorObject) {
            return (
                <CrashView
                    workbench={props.workbench}
                    moduleName={props.moduleInstance.getModule().getName()}
                    error={errorObject.err}
                    errorInfo={errorObject.errInfo}
                    onReload={handleModuleInstanceReload}
                />
            );
        }
    }

    const atomStore = workbenchSession.getAtomStoreMaster().getAtomStoreForModuleInstance(props.moduleInstance.getId());
    if (!atomStore) {
        return null;
    }

    // eslint-disable-next-line @eslint-react/static-components -- Legacy
    const View = props.moduleInstance.getViewFC();
    return (
        <ErrorBoundary moduleInstance={props.moduleInstance}>
            <div className="relative h-full w-full">
                <StatusBanners
                    workbench={props.workbench}
                    moduleInstance={props.moduleInstance}
                    statusIconRef={props.statusIconRef}
                    isVisible={isActive && props.isViewVisible}
                />
                <div className="px-2xs py-2xs h-full w-full">
                    <DebugProfiler
                        id={`${props.moduleInstance.getId()}-view`}
                        statusController={props.moduleInstance.getStatusController()}
                        source={StatusSource.View}
                        guiMessageBroker={props.workbench.getGuiMessageBroker()}
                    >
                        <Provider store={atomStore}>
                            <HydrateQueryClientAtom>
                                <ApplyInterfaceEffectsToView moduleInstance={props.moduleInstance}>
                                    {/* eslint-disable-next-line @eslint-react/static-components -- Legacy */}
                                    <View
                                        viewContext={viewContext}
                                        workbenchSession={props.workbench.getSessionManager().getActiveSession()}
                                        syncSettingsService={dashboard.getSyncSettingsService()}
                                        hoverService={dashboard.getHoverService()}
                                        dashboardSettingsService={dashboard.getDashboardSettingsService()}
                                        workbenchSettings={props.workbench
                                            .getSessionManager()
                                            .getActiveSession()
                                            .getWorkbenchSettings()}
                                        initialSettings={props.moduleInstance.getInitialSettings() || undefined}
                                    />
                                </ApplyInterfaceEffectsToView>
                            </HydrateQueryClientAtom>
                        </Provider>
                    </DebugProfiler>
                </div>
            </div>
        </ErrorBoundary>
    );
});

ViewContent.displayName = "ViewWrapper";
