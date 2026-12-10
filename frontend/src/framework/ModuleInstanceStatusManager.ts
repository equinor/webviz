/**
 * The category of a status decides how it is shown in the module's banners and which actions are offered.
 */
export enum StatusCategory {
    /** The user must change the settings */
    ACTION_REQUIRED = "ACTION_REQUIRED",
    /** The selected dashboard setting value is unavailable in this module */
    DASHBOARD_SETTING_UNAVAILABLE = "DASHBOARD_SETTING_UNAVAILABLE",
    /** The data can't be shown. Stays until the cause is resolved */
    DATA_ERROR = "DATA_ERROR",
    /** A transient failure, e.g. a network error or rate limit */
    RETRYABLE_ERROR = "RETRYABLE_ERROR",
    /** The data is shown, but is affected by something the user should know about */
    WARNING = "WARNING",
}

/**
 * Identifies the contributor of a group of statuses, e.g. `["view"]` or `["settings", "realizationFilter"]`.
 * Each report from a contributor replaces all statuses in its group.
 */
export type StatusGroupKey = readonly string[];

export type StatusAdditionalInfo = Readonly<Record<string, string | number>>;

/** A stacked status, as passed to `StatusStack.summarize` */
export type StackedStatusItem = {
    message: string;
    additionalInfo: StatusAdditionalInfo | null;
};

/**
 * Groups statuses of the same type in the status overview.
 * Currently only used for warnings.
 */
export type StatusStack = {
    key: string;
    /** Shown on the stack, with the number of items, when there is no `summarize` */
    title: string;
    /**
     * Makes the text of the stack from the items it shows.
     * Put the data needed for it in each status' `additionalInfo`.
     */
    summarize?: (items: readonly StackedStatusItem[]) => string;
};

export type Status = {
    category: StatusCategory;
    message: string;
    /**
     * Contributes to the status identity along with its category, message and additional info.
     * Set it to distinguish otherwise identical statuses, e.g. separate request failures.
     */
    key?: string;
    /** Retries the failed operation. Only used for `RETRYABLE_ERROR` */
    retry?: () => void;
    /** Details shown in the status overview, e.g. HTTP status code or endpoint */
    additionalInfo?: StatusAdditionalInfo;
    /** Stacks this status with others of the same type. Only used for `WARNING` */
    stack?: StatusStack;
};

/**
 * Publishes the statuses of a module's view or settings, one group per contributor.
 * Get it with `getStatusManager()` on the view or settings context; it only reaches the groups of that side.
 * Modules normally use it through `useStatusWriter()`.
 */
export interface ModuleInstanceStatusManager {
    /** Replaces the statuses and loading state of the contributor with the given group key. */
    setGroup(groupKey: StatusGroupKey, statuses: readonly Status[], isLoading: boolean): void;
    /** Removes the contributor with the given group key. */
    clearGroup(groupKey: StatusGroupKey): void;
}
