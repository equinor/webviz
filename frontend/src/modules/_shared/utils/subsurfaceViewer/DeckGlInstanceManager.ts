/*
This manager is responsible for managing plugins for DeckGL, forwarding events to them, and adding/adjusting layers based on the plugins' responses.
*/
import type { Layer, PickingInfo } from "@deck.gl/core";
import type { DeckGLProps, DeckGLRef } from "@deck.gl/react";
import type { MapMouseEvent } from "@webviz/subsurface-viewer";
import { v4 } from "uuid";

import { PublishSubscribeDelegate, type PublishSubscribe } from "@lib/utils/PublishSubscribeDelegate";
import type { SubsurfaceViewerWithCameraStateProps } from "@modules/_shared/components/SubsurfaceViewer/_components/SubsurfaceViewerWithCameraState";

export type ContextMenuItem = {
    id: string;
    icon?: React.ReactElement;
    label: string;
    onClick: () => void;
};

export type ContextMenu = {
    /** Position in viewport (client) coordinates, ready to anchor a fixed-positioned menu. */
    position: { x: number; y: number };
    items: ContextMenuItem[];
};

export class DeckGlPlugin {
    private _manager: DeckGlInstanceManager;
    private _id: string;

    constructor(manager: DeckGlInstanceManager) {
        this._manager = manager;
        this._id = v4();
    }

    protected requireRedraw() {
        this._manager.redraw();
    }

    protected requestDisablePanning() {
        this._manager.disableDragInteraction();
    }

    protected requestEnablePanning() {
        this._manager.enableDragInteraction();
    }

    protected getFirstLayerUnderCursorInfo(x: number, y: number): PickingInfo | undefined {
        return this._manager.pickFirstLayerUnderCursorInfo(x, y);
    }

    protected setDragStart() {
        this._manager.setDragStart();
    }

    protected setDragEnd() {
        this._manager.setDragEnd();
    }

    protected setReadoutSuppressed(suppressed: boolean) {
        this._manager.setReadoutSuppressed(this, suppressed);
    }

    protected makeLayerId(layerId: string): string {
        return `${this._id}-${layerId}`;
    }

    protected getDeck() {
        return this._manager.getDeck();
    }

    handleDrag?(pickingInfo: PickingInfo): void;
    handleLayerHover?(pickingInfo: PickingInfo): void;
    /** Return `true` to consume the click and prevent the host's `onMouseEvent` from handling it. */
    handleLayerClick?(pickingInfo: PickingInfo): boolean | void;
    /** Return `true` to consume the click and prevent the host's `onMouseEvent` from handling it. */
    handleClickAway?(): boolean | void;
    handleGlobalMouseHover?(pickingInfo: PickingInfo): void;
    /**
     * Return `true` when the click was handled. A handled click is also consumed, i.e. the host's
     * `onMouseEvent` is not invoked for it and no `handleClickAway` is dispatched.
     */
    handleGlobalMouseClick?(pickingInfo: PickingInfo): boolean;
    handleKeyUpEvent?(key: string): void;
    handleKeyDownEvent?(key: string): void;
    getCursor?(pickingInfo: PickingInfo): string | null;
    getLayers?(): Layer<any>[];
    getContextMenuItems?(pickingInfo: PickingInfo): ContextMenuItem[];
}

export enum DeckGlInstanceManagerTopic {
    REDRAW = "REDRAW",
    CONTEXT_MENU = "CONTEXT_MENU",
    IS_READOUT_SUPPRESSED = "IS_READOUT_SUPPRESSED",
}

export type DeckGlInstanceManagerPayloads = {
    [DeckGlInstanceManagerTopic.REDRAW]: number;
    [DeckGlInstanceManagerTopic.CONTEXT_MENU]: ContextMenu | null;
    [DeckGlInstanceManagerTopic.IS_READOUT_SUPPRESSED]: boolean;
};

type KeyboardEventListener = (event: KeyboardEvent) => void;

export class DeckGlInstanceManager implements PublishSubscribe<DeckGlInstanceManagerPayloads> {
    private _publishSubscribeDelegate = new PublishSubscribeDelegate<DeckGlInstanceManagerPayloads>();

    private _isDragging: boolean = false;
    private _ref: DeckGLRef | null;
    private _plugins: DeckGlPlugin[] = [];
    private _layersIdPluginMap = new Map<string, DeckGlPlugin>();
    private _cursor: string = "auto";
    private _redrawCycle: number = 0;
    private _eventListeners: KeyboardEventListener[] = [];
    private _contextMenu: ContextMenu | null = null;
    private _verticalScale: number = 1;
    private _suppressingReadoutPlugins = new Set<DeckGlPlugin>();

    private _dragInteractionEnabled: boolean = true;

    constructor(ref: DeckGLRef | null) {
        this._ref = ref;
        this.addKeyboardEventListeners();
    }

    setRef(ref: DeckGLRef | null) {
        if (this._ref === ref) {
            return;
        }
        this._ref = ref;
        // The DeckGL instance is replaced (e.g. after a GPU-context-loss remount). Repaint so
        // subscribers rebuild their deck props against the new instance instead of the dead one.
        this.redraw();
    }

    private addKeyboardEventListeners() {
        const handleKeyDown = this.handleKeyDown.bind(this);
        const handleKeyUp = this.handleKeyUp.bind(this);

        this._eventListeners = [handleKeyDown, handleKeyUp];

        document.addEventListener("keyup", handleKeyUp);
        document.addEventListener("keydown", handleKeyDown);
    }

    private maybeRemoveKeyboardEventListeners() {
        for (const listener of this._eventListeners) {
            document.removeEventListener("keydown", listener);
        }
    }

    private handleKeyDown(event: KeyboardEvent) {
        for (const plugin of this._plugins) {
            plugin.handleKeyDownEvent?.(event.key);
        }
    }

    private handleKeyUp(event: KeyboardEvent) {
        for (const plugin of this._plugins) {
            plugin.handleKeyUpEvent?.(event.key);
        }
    }

    addPlugin(plugin: DeckGlPlugin) {
        this._plugins.push(plugin);
    }

    isReadoutSuppressed(): boolean {
        return this._suppressingReadoutPlugins.size > 0;
    }

    setReadoutSuppressed(plugin: DeckGlPlugin, suppressed: boolean): void {
        const wasSuppressed = this.isReadoutSuppressed();

        if (suppressed) {
            this._suppressingReadoutPlugins.add(plugin);
        } else {
            this._suppressingReadoutPlugins.delete(plugin);
        }

        if (wasSuppressed !== this.isReadoutSuppressed()) {
            this._publishSubscribeDelegate.notifySubscribers(DeckGlInstanceManagerTopic.IS_READOUT_SUPPRESSED);
        }
    }

    redraw() {
        this._redrawCycle++;
        this._publishSubscribeDelegate.notifySubscribers(DeckGlInstanceManagerTopic.REDRAW);
    }

    disableDragInteraction() {
        if (!this._dragInteractionEnabled) return;

        this._dragInteractionEnabled = false;
        this.redraw();
    }

    enableDragInteraction() {
        if (this._dragInteractionEnabled) return;

        this._dragInteractionEnabled = true;
        this.redraw();
    }

    getDeck() {
        return this._ref?.deck ?? null;
    }

    /**
     * Temporarily set deck props, run a synchronous function, then restore.
     * IMPORTANT: fn must be synchronous (no await), or you may see visual flicker.
     */
    runWithTemporaryDeckProps<T>(tempProps: Partial<DeckGLProps>, fn: () => T): T | undefined {
        const deck = this._ref?.deck;
        if (!deck) return undefined;

        const prev = {
            views: deck.props.views,
            viewState: deck.props.viewState,
            layerFilter: deck.props.layerFilter,
        };

        deck.setProps(tempProps as any);
        try {
            return fn();
        } finally {
            deck.setProps(prev as any);
        }
    }

    getPublishSubscribeDelegate(): PublishSubscribeDelegate<DeckGlInstanceManagerPayloads> {
        return this._publishSubscribeDelegate;
    }

    makeSnapshotGetter<T extends DeckGlInstanceManagerTopic>(topic: T): () => DeckGlInstanceManagerPayloads[T] {
        const snapshotGetter = (): any => {
            if (topic === DeckGlInstanceManagerTopic.REDRAW) {
                return this._redrawCycle;
            }
            if (topic === DeckGlInstanceManagerTopic.CONTEXT_MENU) {
                return this._contextMenu;
            }
            if (topic === DeckGlInstanceManagerTopic.IS_READOUT_SUPPRESSED) {
                return this.isReadoutSuppressed();
            }

            throw new Error(`Unknown topic ${topic}`);
        };

        return snapshotGetter;
    }

    private getLayerIdFromPickingInfo(pickingInfo: PickingInfo): string | undefined {
        return pickingInfo.layer?.id;
    }

    setDragStart() {
        this._isDragging = true;
    }

    setDragEnd() {
        this._isDragging = false;
    }

    handleDrag(pickingInfo: PickingInfo): void {
        const layerId = this.getLayerIdFromPickingInfo(pickingInfo);
        if (!layerId) {
            return;
        }

        const plugin = this._layersIdPluginMap.get(layerId);
        if (!plugin) {
            return;
        }

        plugin.handleDrag?.(pickingInfo);
    }

    /**
     * Dispatches the event to the plugins. Returns `true` if a plugin consumed the event, in which
     * case the host's `onMouseEvent` handler should not be invoked for it.
     */
    handleMouseEvent(event: MapMouseEvent): boolean {
        if (this._isDragging) {
            return false;
        }

        if (event.type !== "hover") {
            this._contextMenu = null;
            this._publishSubscribeDelegate.notifySubscribers(DeckGlInstanceManagerTopic.CONTEXT_MENU);
        }

        const firstLayerInfo = this.getFirstLayerUnderCursorInfo(event);
        if (!firstLayerInfo || !firstLayerInfo.coordinate) {
            return false;
        }

        const layerId = this.getLayerIdFromPickingInfo(firstLayerInfo);
        const plugin = this._layersIdPluginMap.get(layerId ?? "");
        if (layerId && plugin) {
            if (event.type === "hover") {
                plugin.handleLayerHover?.(firstLayerInfo);
                this._cursor = plugin.getCursor?.(firstLayerInfo) ?? "auto";
            }

            if (event.type === "click") {
                return plugin.handleLayerClick?.(firstLayerInfo) ?? false;
            }

            if (event.type === "contextmenu") {
                const contextMenuItems = plugin.getContextMenuItems?.(firstLayerInfo) ?? [];
                // firstLayerInfo.x/y are CSS pixels relative to the deck.gl canvas; convert to
                // viewport coordinates so the menu can be positioned with `position: fixed`.
                const canvasRect = this.getDeck()?.getCanvas()?.getBoundingClientRect();
                this._contextMenu = {
                    position: {
                        x: firstLayerInfo.x + (canvasRect?.left ?? 0),
                        y: firstLayerInfo.y + (canvasRect?.top ?? 0),
                    },
                    items: contextMenuItems,
                };
                this._publishSubscribeDelegate.notifySubscribers(DeckGlInstanceManagerTopic.CONTEXT_MENU);
            }
            return false;
        }

        let consumed = false;
        const pluginsThatDidNotAcceptEvent: DeckGlPlugin[] = [];
        for (const plugin of this._plugins) {
            if (event.type === "hover") {
                plugin.handleGlobalMouseHover?.(firstLayerInfo);
                this._cursor = "auto";
            } else if (event.type === "click") {
                const accepted = plugin.handleGlobalMouseClick?.(firstLayerInfo);
                if (accepted) {
                    consumed = true;
                } else {
                    pluginsThatDidNotAcceptEvent.push(plugin);
                }
            }
        }

        if (event.type === "click") {
            for (const plugin of pluginsThatDidNotAcceptEvent) {
                if (plugin.handleClickAway?.()) {
                    consumed = true;
                }
            }
        }

        return consumed;
    }

    pickFirstLayerUnderCursorInfo(x: number, y: number): PickingInfo | undefined {
        if (!this._ref?.deck) {
            return undefined;
        }

        const layer =
            this._ref.deck.pickMultipleObjects({ x, y, radius: 10, depth: 1, unproject3D: true }) ?? undefined;

        if (!layer || !layer.length) {
            return undefined;
        }

        const firstLayerInfo = layer[0];
        if (!firstLayerInfo.coordinate) {
            return undefined;
        }

        firstLayerInfo.coordinate = [
            firstLayerInfo.coordinate[0],
            firstLayerInfo.coordinate[1],
            firstLayerInfo.coordinate[2] / this._verticalScale,
        ];

        return firstLayerInfo;
    }

    private getFirstLayerUnderCursorInfo(event: MapMouseEvent): PickingInfo | undefined {
        for (const info of event.infos) {
            if (info.coordinate && info.x) {
                return info;
            }
        }

        return undefined;
    }

    getCursor(cursorState: Parameters<Exclude<DeckGLProps["getCursor"], undefined>>[0]): string {
        if (cursorState.isDragging) {
            return "grabbing";
        }

        return this._cursor;
    }

    makeDeckGlComponentProps(props: SubsurfaceViewerWithCameraStateProps): SubsurfaceViewerWithCameraStateProps {
        const pluginLayerIds: string[] = [];
        const layers = [...(props.layers ?? [])];
        for (const plugin of this._plugins) {
            const pluginLayers = plugin.getLayers?.() ?? [];
            layers.push(...pluginLayers);
            for (const layer of pluginLayers) {
                if (pluginLayerIds.includes(layer.id)) {
                    throw new Error(
                        `Layer with id ${layer.id} is already registered by another plugin. This may lead to unexpected behavior. Make sure to use the makeLayerId method to create unique layer ids in your plugins.`,
                    );
                }
                this._layersIdPluginMap.set(layer.id, plugin);
                pluginLayerIds.push(layer.id);
            }
        }

        if ("verticalScale" in props) {
            this._verticalScale = props.verticalScale ?? 1;
        }

        return {
            ...props,
            onDrag: this.handleDrag.bind(this),
            onMouseEvent: (event) => {
                const consumed = this.handleMouseEvent(event);
                if (!consumed) {
                    props.onMouseEvent?.(event);
                }
            },
            getCursor: (state) => this.getCursor(state),
            layers,
            views: {
                ...props.views,
                viewports: (props.views?.viewports ?? []).map((viewport) => ({
                    ...viewport,
                    layerIds: [...(viewport.layerIds ?? []), ...pluginLayerIds],
                    controller:
                        viewport.controller === false
                            ? false
                            : {
                                  ...(typeof viewport.controller === "object" ? viewport.controller : {}),
                                  dragRotate: this._dragInteractionEnabled,
                                  dragPan: this._dragInteractionEnabled,
                              },
                })),
                layout: props.views?.layout ?? [1, 1],
            },
        };
    }

    beforeDestroy() {
        this.enableDragInteraction();
        this.maybeRemoveKeyboardEventListeners();
    }
}
