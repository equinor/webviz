/**
 * Why are we disabling rules-of-hooks here?
 *
 * Well, we are using several hooks in this class, which is not allowed by this rule.
 * However, we are not using these hooks in a component, but in a utility class.
 * The important thing to remember is that these functions must be called on every render,
 * unconditionally (i.e. not in a conditional statement) and not in a loop.
 * This is exactly what we are doing here. We are only using the class to group the functions together
 * and give additional context to the functions.
 */

/* eslint-disable @eslint-react/rules-of-hooks */
import { useChannelReceiver } from "./internal/DataChannels/hooks/useChannelReceiver";
import { usePublishChannelContents } from "./internal/DataChannels/hooks/usePublishChannelContents";
import { makeScopedStatusManager } from "./internal/PrivateModuleInstanceStatusManager";
import type { ModuleInterfaceTypes } from "./Module";
import type { ModuleInstance, ModuleInstanceTopicValueTypes } from "./ModuleInstance";
import { ModuleInstanceTopic, useModuleInstanceTopicValue } from "./ModuleInstance";
import type { ModuleInstanceLog } from "./ModuleInstanceLog";
import type { ModuleInstanceStatusController } from "./ModuleInstanceStatusController";
import type { ModuleInstanceStatusManager } from "./ModuleInstanceStatusManager";
import type { SyncSettingKey } from "./SyncSettings";
import type { ChannelContentDefinition, KeyKind } from "./types/dataChannnel";
import type { InterfaceBaseType } from "./UniDirectionalModuleComponentsInterface";
import { useInterfaceValue } from "./UniDirectionalModuleComponentsInterface";

/** Whether a context is passed to a module's view or to its settings */
export type ModuleContextKind = "view" | "settings";

export class ModuleContext<TInterfaceTypes extends ModuleInterfaceTypes> {
    protected _moduleInstance: ModuleInstance<TInterfaceTypes, any>;

    constructor(moduleInstance: ModuleInstance<TInterfaceTypes, any>) {
        this._moduleInstance = moduleInstance;
    }

    getInstanceIdString(): string {
        return this._moduleInstance.getId();
    }

    useModuleInstanceTopic<T extends ModuleInstanceTopic>(topic: T): ModuleInstanceTopicValueTypes[T] {
        return useModuleInstanceTopicValue(this._moduleInstance, topic);
    }

    useSyncedSettingKeys(): SyncSettingKey[] {
        return useModuleInstanceTopicValue(this._moduleInstance, ModuleInstanceTopic.SYNCED_SETTINGS);
    }

    setInstanceTitle(title: string): void {
        this._moduleInstance.setTitle(title);
    }

    getStatusController(): ModuleInstanceStatusController {
        return this._moduleInstance.getStatusController();
    }

    /** The log of the module instance. It is stable; write to it from callbacks and effects, not during render. */
    getLogger(): ModuleInstanceLog {
        return this._moduleInstance.getLog();
    }

    useChannelReceiver<TKeyKinds extends KeyKind[]>(options: {
        receiverIdString: string;
        expectedKindsOfKeys: TKeyKinds;
    }): ReturnType<typeof useChannelReceiver<(typeof options)["expectedKindsOfKeys"]>> {
        const receiver = this._moduleInstance.getChannelManager().getReceiver(options.receiverIdString);

        if (!receiver) {
            throw new Error(`Receiver '${options.receiverIdString}' does not exist`);
        }

        return useChannelReceiver(receiver, options.expectedKindsOfKeys);
    }

    usePublishChannelContents(options: {
        channelIdString: string;
        dependencies: any[];
        enabled?: boolean;
        contents: ChannelContentDefinition[];
    }) {
        const channel = this._moduleInstance.getChannelManager().getChannel(options.channelIdString);

        if (!channel) {
            throw new Error(`Channel '${options.channelIdString}' does not exist`);
        }

        return usePublishChannelContents({
            channel,
            ...options,
        });
    }

    useSettingsToViewInterfaceValue<TKey extends keyof TInterfaceTypes["settingsToView"]>(
        key: TKey,
    ): TInterfaceTypes["settingsToView"][TKey] {
        return useInterfaceValue(this._moduleInstance.getUniDirectionalSettingsToViewInterface(), key);
    }

    useViewToSettingsInterfaceValue<TKey extends keyof TInterfaceTypes["viewToSettings"]>(
        key: TKey,
    ): TInterfaceTypes["viewToSettings"][TKey] {
        return useInterfaceValue(this._moduleInstance.getUniDirectionalViewToSettingsInterface(), key);
    }
}

/**
 * The context passed to a module's view or settings: the module context, plus the parts that depend on the side.
 * Created by the framework where it provides the view and the settings.
 */
export class ModuleSideContext<TInterfaceTypes extends ModuleInterfaceTypes> extends ModuleContext<TInterfaceTypes> {
    private readonly _statusManager: ModuleInstanceStatusManager;

    constructor(moduleInstance: ModuleInstance<TInterfaceTypes, any>, kind: ModuleContextKind) {
        super(moduleInstance);
        this._statusManager = makeScopedStatusManager(moduleInstance.getStatusManager(), kind);
    }

    /** Only reaches the status groups of this side (view or settings). Use it with `useStatusWriter()`. */
    getStatusManager(): ModuleInstanceStatusManager {
        return this._statusManager;
    }
}

export type ViewContext<TInterfaceType extends InterfaceBaseType> = Omit<
    ModuleSideContext<TInterfaceType>,
    "useViewToSettingsInterfaceValue" | "useSettingsAtom" | "useSetSettingsAtom" | "useSettingsAtomValue"
>;

export type SettingsContext<TInterfaceType extends InterfaceBaseType> = Omit<
    ModuleSideContext<TInterfaceType>,
    "useSettingsToViewInterfaceValue" | "useViewAtom" | "useViewAtomValue" | "useSetViewAtom"
>;
