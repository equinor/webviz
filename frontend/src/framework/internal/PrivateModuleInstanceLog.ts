import type { LogDetails, ModuleInstanceLog } from "@framework/ModuleInstanceLog";
import { LogSeverity } from "@framework/ModuleInstanceLog";
import { PublishSubscribeDelegate, type PublishSubscribe } from "@lib/utils/PublishSubscribeDelegate";

export type LogEntry = {
    id: number;
    timestampMs: number;
    severity: LogSeverity;
    message: string;
    details: LogDetails | null;
};

export enum ModuleInstanceLogTopic {
    ENTRIES = "ENTRIES",
}

export type ModuleInstanceLogTopicPayloads = {
    [ModuleInstanceLogTopic.ENTRIES]: readonly LogEntry[];
};

const MAX_NUM_ENTRIES = 500;

/**
 * The log of one module instance. Keeps the newest entries in memory, oldest first.
 */
export class PrivateModuleInstanceLog implements ModuleInstanceLog, PublishSubscribe<ModuleInstanceLogTopicPayloads> {
    private readonly _publishSubscribeDelegate = new PublishSubscribeDelegate<ModuleInstanceLogTopicPayloads>();
    private _entries: readonly LogEntry[] = [];
    private _nextId = 0;

    getPublishSubscribeDelegate(): PublishSubscribeDelegate<ModuleInstanceLogTopicPayloads> {
        return this._publishSubscribeDelegate;
    }

    makeSnapshotGetter<T extends ModuleInstanceLogTopic>(topic: T): () => ModuleInstanceLogTopicPayloads[T] {
        return (): ModuleInstanceLogTopicPayloads[T] => {
            if (topic === ModuleInstanceLogTopic.ENTRIES) {
                return this._entries;
            }
            throw new Error(`Unknown topic: ${topic}`);
        };
    }

    debug(message: string, details?: LogDetails): void {
        this.addEntry(LogSeverity.DEBUG, message, details);
    }

    info(message: string, details?: LogDetails): void {
        this.addEntry(LogSeverity.INFO, message, details);
    }

    warn(message: string, details?: LogDetails): void {
        this.addEntry(LogSeverity.WARNING, message, details);
    }

    error(message: string, details?: LogDetails): void {
        this.addEntry(LogSeverity.ERROR, message, details);
    }

    clear(): void {
        if (this._entries.length === 0) {
            return;
        }
        this._entries = [];
        this._publishSubscribeDelegate.notifySubscribers(ModuleInstanceLogTopic.ENTRIES);
    }

    private addEntry(severity: LogSeverity, message: string, details: LogDetails | undefined): void {
        const entry: LogEntry = {
            id: this._nextId++,
            timestampMs: Date.now(),
            severity,
            message,
            details: details ?? null,
        };

        this._entries = [...this._entries, entry].slice(-MAX_NUM_ENTRIES);
        this._publishSubscribeDelegate.notifySubscribers(ModuleInstanceLogTopic.ENTRIES);
    }
}
