export type StatusScenario = {
    isLoading: boolean;
    numWarnings: number;
    numStackedWarnings: number;
    numDataErrors: number;
    numRetryableErrors: number;
    retryableErrorsHaveRetry: boolean;
    retryFailsAgain: boolean;
    useLongMessages: boolean;
};

export const DEFAULT_STATUS_SCENARIO: StatusScenario = {
    isLoading: false,
    numWarnings: 1,
    numStackedWarnings: 3,
    numDataErrors: 0,
    numRetryableErrors: 1,
    retryableErrorsHaveRetry: true,
    retryFailsAgain: false,
    useLongMessages: false,
};
