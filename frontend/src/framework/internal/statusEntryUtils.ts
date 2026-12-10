import { StatusCategory } from "@framework/ModuleInstanceStatusManager";

import type { StatusEntry } from "./PrivateModuleInstanceStatusManager";

const CATEGORY_DISPLAY_ORDER: readonly StatusCategory[] = [
    StatusCategory.ACTION_REQUIRED,
    StatusCategory.DATA_ERROR,
    StatusCategory.RETRYABLE_ERROR,
    StatusCategory.WARNING,
    StatusCategory.DASHBOARD_SETTING_UNAVAILABLE,
];

export type StatusCounts = {
    numActionRequired: number;
    /** Retryable errors */
    numRequestFailures: number;
    /** Data errors */
    numErrors: number;
    numWarnings: number;
    numDashboardSettingsUnavailable: number;
};

export type StatusItem = {
    stack: StatusEntry["stack"];
    entries: StatusEntry[];
};

export function makeStatusItems(entries: readonly StatusEntry[]): StatusItem[] {
    const items: StatusItem[] = [];
    const stackItems = new Map<string, StatusItem>();

    for (const entry of entries) {
        if (!entry.stack) {
            items.push({ stack: null, entries: [entry] });
            continue;
        }

        const stackItem = stackItems.get(entry.stack.key);
        if (stackItem) {
            stackItem.entries.push(entry);
            continue;
        }

        const newStackItem: StatusItem = { stack: entry.stack, entries: [entry] };
        stackItems.set(entry.stack.key, newStackItem);
        items.push(newStackItem);
    }

    return items;
}

/**
 * Returns the status entries to display, most severe first. Equal statuses from several contributors are shown
 * once - preferring one that can be retried. While loading, only statuses that require action are shown, since
 * the final status can't be determined yet.
 */
export function makeDisplayedStatusEntries(statusEntries: readonly StatusEntry[], isLoading: boolean): StatusEntry[] {
    const entriesByIdentity = new Map<string, StatusEntry>();
    for (const entry of statusEntries) {
        if (isLoading && entry.category !== StatusCategory.ACTION_REQUIRED) {
            continue;
        }

        const existingEntry = entriesByIdentity.get(entry.identity);
        if (!existingEntry || (!existingEntry.canRetry && entry.canRetry)) {
            entriesByIdentity.set(entry.identity, entry);
        }
    }

    return Array.from(entriesByIdentity.values()).sort(function compareSeverity(a, b) {
        return CATEGORY_DISPLAY_ORDER.indexOf(a.category) - CATEGORY_DISPLAY_ORDER.indexOf(b.category);
    });
}

export function makeActionRequiredText(count: number): string {
    return `${count} ${count === 1 ? "setting has" : "settings have"} invalid values`;
}

export function countStatusEntries(
    statusEntries: readonly StatusEntry[],
    predicate?: (entry: StatusEntry) => boolean,
): StatusCounts {
    const counts: StatusCounts = {
        numActionRequired: 0,
        numRequestFailures: 0,
        numErrors: 0,
        numWarnings: 0,
        numDashboardSettingsUnavailable: 0,
    };
    for (const entry of statusEntries) {
        if (predicate && !predicate(entry)) {
            continue;
        }
        if (entry.category === StatusCategory.ACTION_REQUIRED) {
            counts.numActionRequired++;
        } else if (entry.category === StatusCategory.RETRYABLE_ERROR) {
            counts.numRequestFailures++;
        } else if (entry.category === StatusCategory.WARNING) {
            counts.numWarnings++;
        } else if (entry.category === StatusCategory.DASHBOARD_SETTING_UNAVAILABLE) {
            counts.numDashboardSettingsUnavailable++;
        } else {
            counts.numErrors++;
        }
    }
    return counts;
}
