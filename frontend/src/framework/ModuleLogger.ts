import { useModuleInstanceReactContext } from "./internal/ModuleInstanceReactContext";

export enum LogSeverity {
    DEBUG = "DEBUG",
    INFO = "INFO",
    WARNING = "WARNING",
    ERROR = "ERROR",
}

/** Additional information shown with a log entry, e.g. endpoint, status code or duration */
export type LogDetails = Readonly<Record<string, string | number>>;

/**
 * Writes to the log of a module instance. Get one with `useLogger()`.
 *
 * The log only appends, so don't write to it during render - every re-render would add the entry again.
 * Use it in callbacks and effects.
 */
export interface ModuleLogger {
    debug(message: string, details?: LogDetails): void;
    info(message: string, details?: LogDetails): void;
    warn(message: string, details?: LogDetails): void;
    error(message: string, details?: LogDetails): void;
}

/**
 * Returns the logger of the module instance whose view or settings it is used in. The logger is stable.
 */
export function useLogger(): ModuleLogger {
    return useModuleInstanceReactContext().getLog();
}
