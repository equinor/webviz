import { isEqual } from "lodash-es";

import type { ModuleInstanceLog } from "@framework/ModuleInstanceLog";
import type { ModuleInstanceStatusManager, StatusGroupKey } from "@framework/ModuleInstanceStatusManager";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import type { AddStatusOptions, StatusToWrite, StatusWriter } from "@framework/StatusWriter";

import { makeStatusIdentity } from "./PrivateModuleInstanceStatusManager";

/**
 * Collects the statuses of one contributor and publishes them as its group in the status manager.
 *
 * With `resetOnRender`, `beginRender()` resets the statuses on every render, and `publish()` publishes them after
 * the render has been committed. Otherwise, every change is published right away.
 *
 * Opted-in errors and warnings are logged when published and absent from the previous publish.
 * Action required is never logged: it is a current state of the settings, not an event.
 */
export class PrivateStatusWriter implements StatusWriter {
    private readonly _statusManager: ModuleInstanceStatusManager;
    private _groupKey: StatusGroupKey;
    private _resetOnRender: boolean;
    private _logger: ModuleInstanceLog | null;
    private _publishedGroupKey: StatusGroupKey | null = null;
    private _isMounted = false;
    private _statuses: StatusToWrite[] = [];
    private _isLoading = false;
    // Kept on unpublish, so a remount (e.g. by React's StrictMode) doesn't log the same statuses again
    private _loggedIdentities: ReadonlySet<string> = new Set();

    constructor(
        statusManager: ModuleInstanceStatusManager,
        groupKey: StatusGroupKey,
        resetOnRender: boolean,
        logger: ModuleInstanceLog | null,
    ) {
        this._statusManager = statusManager;
        this._groupKey = groupKey;
        this._resetOnRender = resetOnRender;
        this._logger = logger;
    }

    beginRender(groupKey: StatusGroupKey, resetOnRender: boolean, logger: ModuleInstanceLog | null): void {
        this._groupKey = groupKey;
        this._resetOnRender = resetOnRender;
        this._logger = logger;
        if (resetOnRender) {
            this._statuses = [];
            this._isLoading = false;
        }
    }

    addError(message: string, options?: AddStatusOptions): void {
        this.add({ category: StatusCategory.DATA_ERROR, message, ...options });
    }

    addWarning(message: string, options?: AddStatusOptions): void {
        this.add({ category: StatusCategory.WARNING, message, ...options });
    }

    flagActionRequired(message: string, options?: AddStatusOptions): void {
        this.add({ category: StatusCategory.ACTION_REQUIRED, message, ...options });
    }

    flagDashboardSettingUnavailable(message: string, options?: AddStatusOptions): void {
        this.add({ category: StatusCategory.DASHBOARD_SETTING_UNAVAILABLE, message, ...options });
    }

    addRetryableError(message: string, retry?: () => void, options?: AddStatusOptions): void {
        this.add({ category: StatusCategory.RETRYABLE_ERROR, message, retry, ...options });
    }

    set(statuses: readonly StatusToWrite[]): void {
        this._statuses = [...statuses];
        this.publishIfNotResetOnRender();
    }

    clear(): void {
        this.set([]);
    }

    setLoading(isLoading: boolean): void {
        this._isLoading = isLoading;
        this.publishIfNotResetOnRender();
    }

    /**
     * Called after each committed render. Also (re-)publishes after a remount.
     */
    publish(): void {
        this._isMounted = true;

        if (this._publishedGroupKey && !isEqual(this._publishedGroupKey, this._groupKey)) {
            this._statusManager.clearGroup(this._publishedGroupKey);
        }

        this._statusManager.setGroup(this._groupKey, this._statuses, this._isLoading);
        this._publishedGroupKey = this._groupKey;
        this.logNewStatuses();
    }

    /**
     * Called on unmount. Later calls, e.g. from callbacks that resolve after unmount, are not published.
     */
    unpublish(): void {
        this._isMounted = false;
        if (this._publishedGroupKey) {
            this._statusManager.clearGroup(this._publishedGroupKey);
            this._publishedGroupKey = null;
        }
    }

    private add(status: StatusToWrite): void {
        this._statuses.push(status);
        this.publishIfNotResetOnRender();
    }

    private logNewStatuses(): void {
        const logger = this._logger;
        if (!logger) {
            this._loggedIdentities = new Set();
            return;
        }

        const identities = new Set<string>();
        for (const status of this._statuses) {
            if (
                !status.log ||
                status.category === StatusCategory.ACTION_REQUIRED ||
                status.category === StatusCategory.DASHBOARD_SETTING_UNAVAILABLE
            ) {
                continue;
            }
            const identity = makeStatusIdentity(status);
            if (identities.has(identity)) {
                continue;
            }
            identities.add(identity);
            if (this._loggedIdentities.has(identity)) {
                continue;
            }

            const details = status.additionalInfo ?? undefined;
            if (status.category === StatusCategory.WARNING) {
                logger.warn(status.message, details);
            } else {
                logger.error(status.message, details);
            }
        }
        this._loggedIdentities = identities;
    }

    private publishIfNotResetOnRender(): void {
        if (!this._resetOnRender && this._isMounted) {
            this.publish();
        }
    }
}
