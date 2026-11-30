import React from "react";

import type { ModuleViewProps } from "@framework/Module";
import type { StackedStatusItem, StatusStack } from "@framework/ModuleInstanceStatus";
import { useLogger } from "@framework/ModuleLogger";
import { useStatusWriter } from "@framework/StatusWriter";
import { Button } from "@lib/components/Button";
import { Typography } from "@lib/components/Typography";

import type { Interfaces } from "./interfaces";

const RETRY_DURATION_MS = 1500;
const LONG_MESSAGE_SUFFIX =
    " This sentence is only here to make the message long enough to check how the status GUI truncates and wraps text in narrow and wide modules.";

const STACKED_WARNINGS_STACK: StatusStack = {
    key: "dbg-missing-items",
    title: "Items missing in the data",
    summarize: summarizeMissingItems,
};

function summarizeMissingItems(items: readonly StackedStatusItem[]): string {
    const itemNames = items.map((item) => String(item.additionalInfo?.item ?? "?"));
    return `Missing items: ${itemNames.join(", ")}`;
}

export function View(props: ModuleViewProps<Interfaces>): React.ReactNode {
    const scenario = props.viewContext.useSettingsToViewInterfaceValue("scenario");
    const statusWriter = useStatusWriter({ groupKey: ["scenario"] });
    const logger = useLogger();

    const [attemptCounts, setAttemptCounts] = React.useState<Record<number, number>>({});
    const [resolvedIndices, setResolvedIndices] = React.useState<number[]>([]);
    const [retryingIndices, setRetryingIndices] = React.useState<number[]>([]);
    const timeoutsRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);

    React.useEffect(function clearTimeoutsOnUnmount() {
        const timeouts = timeoutsRef.current;
        return function clearTimeouts() {
            timeouts.forEach(clearTimeout);
        };
    }, []);

    function makeMessage(message: string): string {
        return scenario.useLongMessages ? `${message}${LONG_MESSAGE_SUFFIX}` : message;
    }

    function retryError(index: number) {
        logger.info(`Retrying synthetic request ${index + 1}`);
        setRetryingIndices((previous) => [...previous, index]);

        const failsAgain = scenario.retryFailsAgain;
        const timeout = setTimeout(function finishRetry() {
            setRetryingIndices((previous) => previous.filter((retryingIndex) => retryingIndex !== index));
            if (failsAgain) {
                setAttemptCounts((previous) => ({ ...previous, [index]: (previous[index] ?? 0) + 1 }));
                logger.error(`Synthetic request ${index + 1} failed again`, { statusCode: 503 });
                return;
            }
            setResolvedIndices((previous) => [...previous, index]);
            logger.info(`Synthetic request ${index + 1} succeeded`);
        }, RETRY_DURATION_MS);
        timeoutsRef.current.push(timeout);
    }

    function handleResetRetryableErrors() {
        setResolvedIndices([]);
        setAttemptCounts({});
    }

    statusWriter.setLoading(scenario.isLoading || retryingIndices.length > 0);

    for (let index = 0; index < scenario.numWarnings; index++) {
        statusWriter.addWarning(makeMessage(`Warning ${index + 1}: some data could not be found`));
    }

    for (let index = 0; index < scenario.numStackedWarnings; index++) {
        statusWriter.addWarning(makeMessage(`Item ${index + 1} is missing in the data`), {
            stack: STACKED_WARNINGS_STACK,
            additionalInfo: { item: index + 1 },
        });
    }

    for (let index = 0; index < scenario.numDataErrors; index++) {
        statusWriter.addError(makeMessage(`Data error ${index + 1}: the data could not be processed`), {
            additionalInfo: { statusCode: 500, endpoint: "/dbg/synthetic/data" },
        });
    }

    for (let index = 0; index < scenario.numRetryableErrors; index++) {
        if (resolvedIndices.includes(index) || retryingIndices.includes(index)) {
            continue;
        }
        const retry = scenario.retryableErrorsHaveRetry
            ? function retrySyntheticRequest() {
                  retryError(index);
              }
            : undefined;
        statusWriter.addRetryableError(makeMessage(`Request ${index + 1} failed: service unavailable`), retry, {
            key: `request-${index}-attempt-${attemptCounts[index] ?? 0}`,
            additionalInfo: { statusCode: 503, endpoint: `/dbg/synthetic/request/${index + 1}` },
        });
    }

    return (
        <div className="gap-y-xs p-md flex h-full w-full flex-col items-start justify-center">
            <Typography as="p" size="sm">
                This module reports synthetic statuses. Change them in the settings.
            </Typography>
            <Typography as="p" size="xs" tone="neutral">
                {`Retryable errors resolved by retry: ${resolvedIndices.length}, retrying: ${retryingIndices.length}`}
            </Typography>
            <Button size="small" variant="outlined" tone="neutral" onClick={handleResetRetryableErrors}>
                Reset retryable errors
            </Button>
        </div>
    );
}
