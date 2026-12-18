/**
 * Common utility for navigating in a list via the keyboard
 */

import type React from "react";

import { inRange, sortBy } from "lodash-es";
import { Key } from "ts-key-enum";

export type ListKeyboardNavigationHandlerArgs<T> = {
    /** The original keyboard event */
    event: React.KeyboardEvent;

    /** A list of all selectable items. Internal comparators expects primitive items */
    listItems: T[];
    /** A subset of listItems with the current selection */
    selectedItems: T[];

    /** Allows multiple items being selected */
    allowMultiselect: boolean;

    /** The indexes in listItems that should be ignored during selection */
    disabledIndices: number[];

    currentFocusIndex: number;
    currentAnchorIndex: number;

    /** The length to jump on page-up and page-down */
    pageSize: number;

    /** If true, the focused row is selected as the focus moves */
    selectOnFocusMove: boolean;
};

/**
 * Handler utility to handle a selection in a list: moving a focused row, multi-select, selection anchor, etc.
 * @param args Args for keyboard navigation
 * @returns An object with the new focus index, anchor index, and selection. If no changes are made, returns an empty object.
 */
export function handleListKeyboardNavigation<T>(args: ListKeyboardNavigationHandlerArgs<T>): {
    newFocusIndex?: number;
    newAnchorIndex?: number;
    newSelection?: T[];
} {
    // Guard clauses. To keep the check simple, we assume equal length implies everything is disabled
    if (isListIndexMoveKey(args.event.key) && args.listItems.length === args.disabledIndices.length) {
        args.event.preventDefault();
        return {};
    }
    if (isListSelectKey(args.event.key) && args.listItems.length === args.disabledIndices.length) {
        args.event.preventDefault();
        return {};
    }
    if (isListSelectKey(args.event.key) && args.disabledIndices.includes(args.currentFocusIndex)) {
        args.event.preventDefault();
        return {};
    }
    if (isListSelectKey(args.event.key) && !inRange(args.currentFocusIndex, 0, args.listItems.length)) {
        args.event.preventDefault();
        return {};
    }

    if (isListIndexMoveKey(args.event.key)) {
        args.event.preventDefault();

        const newFocusIndex = moveListIndex({
            key: args.event.key,
            currentIndex: args.currentFocusIndex,
            disabledIndices: args.disabledIndices,
            min: 0,
            max: args.listItems.length - 1,
            pageSize: args.pageSize,
        })!;

        if (newFocusIndex === args.currentFocusIndex && newFocusIndex === args.currentAnchorIndex) {
            return {};
        }

        if (args.event.shiftKey && args.allowMultiselect) {
            const [from, to] = sortBy([args.currentAnchorIndex, newFocusIndex]);

            const newSelection = args.listItems
                .slice(from, to + 1)
                .filter((o, i) => !args.disabledIndices.includes(from + i));

            return {
                newFocusIndex,
                newSelection,
                // Anchor stays in previous position
            };
        } else if (args.selectOnFocusMove && !(args.allowMultiselect && args.event.ctrlKey)) {
            return {
                newFocusIndex,
                newAnchorIndex: newFocusIndex,
                newSelection: args.listItems.slice(newFocusIndex, newFocusIndex + 1),
            };
        } else {
            return {
                newFocusIndex,
                newAnchorIndex: newFocusIndex,
            };
        }
    }

    if (isListSelectKey(args.event.key) && !args.allowMultiselect) {
        args.event.preventDefault();

        const focusedItem = args.listItems[args.currentFocusIndex];

        if (args.selectedItems[0] === focusedItem) {
            return {
                newSelection: [],
            };
        }

        return {
            newSelection: [focusedItem],
        };
    } else if (isListSelectKey(args.event.key)) {
        args.event.preventDefault();

        const focusedItem = args.listItems[args.currentFocusIndex];

        const isSelected = args.selectedItems.includes(focusedItem);

        let newSelection: T[];

        if (isSelected) {
            newSelection = args.selectedItems.filter((item) => item !== focusedItem);
        } else {
            newSelection = [...args.selectedItems, focusedItem];
        }

        return {
            newSelection,
        };
    } else if (isListSelectAllKey(args.event.key) && args.allowMultiselect && args.event.ctrlKey) {
        args.event.preventDefault();

        return { newSelection: args.listItems.filter((o, i) => !args.disabledIndices.includes(i)) };
    } else if (isListDeselectAllKey(args.event.key) && args.allowMultiselect && args.event.ctrlKey) {
        args.event.preventDefault();

        return { newSelection: [] };
    }

    return {};
}

type MoveListIndexArgs = {
    key: string;
    currentIndex: number;
    pageSize: number;
    min: number;
    max: number;
    disabledIndices: number[];
};

function sanitizeNewIndex(newIndex: number, args: MoveListIndexArgs) {
    // Assume that any existing index was valid
    if (newIndex === args.currentIndex) return newIndex;

    function searchDownwards(from: number) {
        if (from < args.min) return args.min;
        if (!args.disabledIndices?.includes(from)) return from;
        return searchDownwards(from - 1);
    }

    function searchUpwards(from: number) {
        if (from > args.max) return args.max;
        if (!args.disabledIndices?.includes(from)) return from;

        return searchUpwards(from + 1);
    }

    const activeMin = searchUpwards(args.min);
    const activeMax = searchDownwards(args.max);

    if (newIndex <= activeMin) return activeMin;
    if (newIndex >= activeMax) return activeMax;

    if (newIndex < args.currentIndex) return searchDownwards(newIndex);
    if (newIndex > args.currentIndex) return searchUpwards(newIndex);

    return args.currentIndex;
}

function moveListIndex(args: MoveListIndexArgs): number | null {
    const { key, currentIndex, pageSize, min, max } = args;

    switch (key) {
        case Key.ArrowUp:
            return sanitizeNewIndex(currentIndex - 1, args);

        case Key.ArrowDown:
            return sanitizeNewIndex(currentIndex + 1, args);

        case Key.PageUp:
            return sanitizeNewIndex(currentIndex - pageSize, args);

        case Key.PageDown:
            return sanitizeNewIndex(currentIndex + pageSize, args);

        case Key.Home:
            return sanitizeNewIndex(min, args);

        case Key.End:
            return sanitizeNewIndex(max, args);

        default:
            return null;
    }
}

function isListSelectAllKey(key: string) {
    return key === "a";
}

function isListDeselectAllKey(key: string) {
    return key === "d";
}

function isListSelectKey(key: string): boolean {
    return [Key.Enter, " "].includes(key as Key);
}

function isListIndexMoveKey(key: string): boolean {
    return [Key.ArrowUp, Key.ArrowDown, Key.PageUp, Key.PageDown, Key.Home, Key.End].includes(key as Key);
}

export function ensureKeyboardSelectionInView(currentViewStart: number, keyboardFocusIndex: number, viewSize: number) {
    if (keyboardFocusIndex >= currentViewStart + viewSize) {
        return Math.max(0, keyboardFocusIndex - viewSize + 1);
    }

    if (keyboardFocusIndex <= currentViewStart) {
        return keyboardFocusIndex;
    }

    return currentViewStart;
}
