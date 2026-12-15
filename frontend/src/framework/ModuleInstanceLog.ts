export enum LogSeverity {
    DEBUG = "DEBUG",
    INFO = "INFO",
    WARNING = "WARNING",
    ERROR = "ERROR",
}

/** Additional information shown with a log entry, e.g. endpoint, status code or duration */
export type LogDetails = Readonly<Record<string, string | number>>;

/**
 * Writes to the log of a module instance. Get it with `getLogger()` on the view or settings context; it is stable.
 *
 * The log only appends, so don't write to it during render - every re-render would add the entry again.
 * Use it in callbacks and effects.
 */
export interface ModuleInstanceLog {
    debug(message: string, details?: LogDetails): void;
    info(message: string, details?: LogDetails): void;
    warn(message: string, details?: LogDetails): void;
    error(message: string, details?: LogDetails): void;
}
