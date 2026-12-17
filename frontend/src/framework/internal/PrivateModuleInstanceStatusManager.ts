import { isEqual } from "lodash-es";

import type {
    ModuleInstanceStatusManager,
    Status,
    StatusAdditionalInfo,
    StatusGroupKey,
    StatusStack,
} from "@framework/ModuleInstanceStatusManager";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { PublishSubscribeDelegate, type PublishSubscribe } from "@lib/utils/PublishSubscribeDelegate";

/**
 * A reported status as published to the UI. Plain data, so snapshots can be compared by content.
 * Actions go through the manager by ID, which always uses the latest reported callbacks.
 */
export type StatusEntry = {
    /** Unique per entry: group key, identity and occurrence */
    id: string;
    /** Category, key, message and details. Equal statuses share it */
    identity: string;
    groupKey: StatusGroupKey;
    category: StatusCategory;
    message: string;
    additionalInfo: StatusAdditionalInfo | null;
    canRetry: boolean;
    /** Only set for warnings. Without `summarize`, which is used through the manager */
    stack: Omit<StatusStack, "summarize"> | null;
};

export enum ModuleInstanceStatusManagerTopic {
    STATUSES = "STATUSES",
    LOADING = "LOADING",
}

export type ModuleInstanceStatusManagerTopicPayloads = {
    [ModuleInstanceStatusManagerTopic.STATUSES]: readonly StatusEntry[];
    [ModuleInstanceStatusManagerTopic.LOADING]: boolean;
};

type StoredStatus = StatusEntry & {
    retry: (() => void) | null;
    summarizeStack: StatusStack["summarize"] | null;
};

/**
 * Holds the current status of one module instance: the statuses reported by its contributors, grouped by
 * group key, and whether any contributor is loading. Status is the state of what the view shows right now - it is
 * not logged.
 */
export class PrivateModuleInstanceStatusManager
    implements ModuleInstanceStatusManager, PublishSubscribe<ModuleInstanceStatusManagerTopicPayloads>
{
    private readonly _publishSubscribeDelegate =
        new PublishSubscribeDelegate<ModuleInstanceStatusManagerTopicPayloads>();
    private readonly _groups = new Map<string, StoredStatus[]>();
    private readonly _loadingGroups = new Set<string>();
    private _statusEntries: readonly StatusEntry[] = [];
    private _isLoading = false;

    getPublishSubscribeDelegate(): PublishSubscribeDelegate<ModuleInstanceStatusManagerTopicPayloads> {
        return this._publishSubscribeDelegate;
    }

    makeSnapshotGetter<T extends ModuleInstanceStatusManagerTopic>(
        topic: T,
    ): () => ModuleInstanceStatusManagerTopicPayloads[T] {
        return (): ModuleInstanceStatusManagerTopicPayloads[T] => {
            if (topic === ModuleInstanceStatusManagerTopic.STATUSES) {
                return this._statusEntries as ModuleInstanceStatusManagerTopicPayloads[T];
            }
            if (topic === ModuleInstanceStatusManagerTopic.LOADING) {
                return this._isLoading as ModuleInstanceStatusManagerTopicPayloads[T];
            }
            throw new Error(`Unknown topic: ${topic}`);
        };
    }

    getStatusEntries(): readonly StatusEntry[] {
        return this._statusEntries;
    }

    isLoading(): boolean {
        return this._isLoading;
    }

    /** Publishes a contributor's current statuses and loading state. */
    setGroup(groupKey: StatusGroupKey, statuses: readonly Status[], isLoading: boolean): void {
        const serializedGroupKey = JSON.stringify(groupKey);
        this._groups.set(serializedGroupKey, makeStoredStatuses(groupKey, statuses));
        if (isLoading) {
            this._loadingGroups.add(serializedGroupKey);
        } else {
            this._loadingGroups.delete(serializedGroupKey);
        }
        this.publishGroupChanges();
    }

    /** Removes a contributor and its current status and loading state. */
    clearGroup(groupKey: StatusGroupKey): void {
        const serializedGroupKey = JSON.stringify(groupKey);
        this._groups.delete(serializedGroupKey);
        this._loadingGroups.delete(serializedGroupKey);
        this.publishGroupChanges();
    }

    private publishGroupChanges(): void {
        const isAnyGroupLoading = this._loadingGroups.size > 0;
        const loadingChanged = this._isLoading !== isAnyGroupLoading;
        this._isLoading = isAnyGroupLoading;

        this.publishStatusEntriesIfChanged();
        if (loadingChanged) {
            this._publishSubscribeDelegate.notifySubscribers(ModuleInstanceStatusManagerTopic.LOADING);
        }
    }

    /** Retries all active requests represented by the displayed status. */
    retry(id: string): void {
        const status = this.findStoredStatus(id);
        if (!status) {
            return;
        }

        this.retryMatching(status.identity);
    }

    /** Retries every active request with a retry callback. */
    retryAll(): void {
        this.retryMatching(null);
    }

    /**
     * Calls one retry callback per status identity. Contributors reporting the same failed operation report the same
     * identity, and retrying it once retries it for all of them.
     */
    private retryMatching(identity: string | null): void {
        const callbacksByIdentity = new Map<string, () => void>();
        for (const statuses of this._groups.values()) {
            for (const status of statuses) {
                if (
                    status.retry &&
                    (identity === null || status.identity === identity) &&
                    !callbacksByIdentity.has(status.identity)
                ) {
                    callbacksByIdentity.set(status.identity, status.retry);
                }
            }
        }
        for (const callback of callbacksByIdentity.values()) {
            callback();
        }
    }

    /**
     * Makes the text of a stacked banner showing the given statuses, using the latest reported `summarize` of
     * their stack. Returns null if their stack has no `summarize`.
     */
    summarizeStack(ids: readonly string[]): string | null {
        const requestedIds = new Set(ids);
        const statusesById = new Map<string, StoredStatus>();
        for (const groupStatuses of this._groups.values()) {
            for (const status of groupStatuses) {
                if (requestedIds.has(status.id)) {
                    statusesById.set(status.id, status);
                }
            }
        }
        const statuses = ids.flatMap((id) => {
            const status = statusesById.get(id);
            return status ? [status] : [];
        });
        const summarize = statuses.find((status) => status.summarizeStack)?.summarizeStack;
        if (!summarize) {
            return null;
        }

        return summarize(
            statuses.map((status) => ({ message: status.message, additionalInfo: status.additionalInfo })),
        );
    }

    private findStoredStatus(id: string): StoredStatus | undefined {
        for (const statuses of this._groups.values()) {
            const status = statuses.find((candidate) => candidate.id === id);
            if (status) {
                return status;
            }
        }
        return undefined;
    }

    private publishStatusEntriesIfChanged(): void {
        const statusEntries: StatusEntry[] = [];
        for (const statuses of this._groups.values()) {
            for (const status of statuses) {
                statusEntries.push({
                    id: status.id,
                    identity: status.identity,
                    groupKey: status.groupKey,
                    category: status.category,
                    message: status.message,
                    additionalInfo: status.additionalInfo,
                    canRetry: status.canRetry,
                    stack: status.stack,
                });
            }
        }

        if (isEqual(statusEntries, this._statusEntries)) {
            return;
        }

        this._statusEntries = statusEntries;
        this._publishSubscribeDelegate.notifySubscribers(ModuleInstanceStatusManagerTopic.STATUSES);
    }
}

/**
 * Limits a status manager to the groups under `scope`, e.g. `"view"`: group key `["data"]` becomes
 * `["view", "data"]`. Contributors in one scope can't reach the groups of another.
 */
export function makeScopedStatusManager(
    statusManager: ModuleInstanceStatusManager,
    scope: string,
): ModuleInstanceStatusManager {
    return {
        setGroup(groupKey, statuses, isLoading) {
            statusManager.setGroup([scope, ...groupKey], statuses, isLoading);
        },
        clearGroup(groupKey) {
            statusManager.clearGroup([scope, ...groupKey]);
        },
    };
}

/** Category, key, message and details (independent of their order). Equal statuses share it. */
export function makeStatusIdentity(status: Status): string {
    const details = status.additionalInfo
        ? Object.entries(status.additionalInfo).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        : null;
    return JSON.stringify([status.category, status.key ?? null, status.message, details]);
}

function makeStoredStatuses(groupKey: StatusGroupKey, statuses: readonly Status[]): StoredStatus[] {
    const storedStatuses: StoredStatus[] = [];
    const occurrences = new Map<string, number>();

    for (const status of statuses) {
        const identity = makeStatusIdentity(status);
        const occurrence = occurrences.get(identity) ?? 0;
        occurrences.set(identity, occurrence + 1);
        const id = JSON.stringify([groupKey, identity, occurrence]);

        const retry = status.category === StatusCategory.RETRYABLE_ERROR ? (status.retry ?? null) : null;
        const stack = status.category === StatusCategory.WARNING ? (status.stack ?? null) : null;
        storedStatuses.push({
            id,
            identity,
            groupKey: [...groupKey],
            category: status.category,
            message: status.message,
            additionalInfo: status.additionalInfo ?? null,
            canRetry: retry !== null,
            stack: stack ? { key: stack.key, title: stack.title } : null,
            retry,
            summarizeStack: stack?.summarize ?? null,
        });
    }

    return storedStatuses;
}
