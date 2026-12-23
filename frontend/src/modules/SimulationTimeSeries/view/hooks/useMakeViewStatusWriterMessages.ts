import { useAtomValue } from "jotai";

import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { DeltaEnsemble } from "@framework/DeltaEnsemble";
import { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { ViewContext } from "@framework/ModuleContext";
import type { StackedStatusItem, StatusStack } from "@framework/ModuleInstanceStatusManager";
import type { RegularEnsemble } from "@framework/RegularEnsemble";
import { useStatusWriter } from "@framework/StatusWriter";
import { isEnsembleIdentOfType } from "@framework/utils/ensembleIdentUtils";
import { useLogQueries } from "@framework/utils/queryLogging";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";
import { makeVectorStatusDetails, summarizeVectorsPerEnsemble } from "@modules/SimulationTimeSeries/utils/statusUtils";

import type { Interfaces } from "../../interfaces";
import {
    resampleFrequencyAtom,
    showHistoricalAtom,
    showObservationsAtom,
    vectorSpecificationsAtom,
} from "../atoms/baseAtoms";
import { effectiveTimestampUtcMsAtom, isTimestampDashboardControlledAtom } from "../atoms/dashboardSettingAtoms";
import { queryIsFetchingAtom } from "../atoms/derivedAtoms";
import {
    vectorObservationsQueriesAtom,
    regularEnsembleHistoricalVectorDataQueriesAtom,
    vectorDataQueriesAtom,
    vectorDataWarningsAtom,
    vectorStatisticsWarningsAtom,
    vectorStatisticsQueriesAtom,
} from "../atoms/queryAtoms";

const VECTOR_DATA_WARNINGS_STACK: StatusStack = {
    key: "vector-data-warnings",
    title: "Warnings for time series data",
    summarize: summarizeVectorDataWarnings,
};

function summarizeVectorDataWarnings(items: readonly StackedStatusItem[]): string {
    return summarizeVectorsPerEnsemble(items, "in");
}

export function useMakeViewStatusWriterMessages(
    viewContext: ViewContext<Interfaces>,
    parameterDisplayName: string | null,
    ensemblesWithoutParameter: (RegularEnsemble | DeltaEnsemble)[],
) {
    const statusWriter = useStatusWriter(viewContext);
    const ensembleSet = useAtomValue(EnsembleSetAtom);
    const resampleFrequency = useAtomValue(resampleFrequencyAtom);
    const vectorSpecifications = useAtomValue(vectorSpecificationsAtom);
    const showHistorical = useAtomValue(showHistoricalAtom);
    const showObservations = useAtomValue(showObservationsAtom);
    const vectorRealizationsQueries = useAtomValue(vectorDataQueriesAtom);
    const vectorStatisticsQueries = useAtomValue(vectorStatisticsQueriesAtom);
    const vectorHistoricalQueries = useAtomValue(regularEnsembleHistoricalVectorDataQueriesAtom);
    const vectorObservationsQueries = useAtomValue(vectorObservationsQueriesAtom);
    const vectorDataWarnings = [...useAtomValue(vectorDataWarningsAtom), ...useAtomValue(vectorStatisticsWarningsAtom)];
    const isQueryFetching = useAtomValue(queryIsFetchingAtom);
    const effectiveTimestampUtcMs = useAtomValue(effectiveTimestampUtcMsAtom);
    const isTimestampDashboardControlled = useAtomValue(isTimestampDashboardControlledAtom);

    statusWriter.setLoading(isQueryFetching);

    // Query errors
    reportQueryErrors(statusWriter, vectorRealizationsQueries);
    reportQueryErrors(statusWriter, vectorStatisticsQueries);
    reportQueryErrors(statusWriter, vectorHistoricalQueries.queryResults);
    reportQueryErrors(statusWriter, vectorObservationsQueries.queryResults);
    useLogQueries(viewContext, [
        ...vectorRealizationsQueries,
        ...vectorStatisticsQueries,
        ...vectorHistoricalQueries.queryResults,
        ...vectorObservationsQueries.queryResults,
    ]);

    // Warnings reported by the back-end alongside the realization data
    // Realization and statistics queries can report the same warning, so de-duplicate the messages
    const warningsByMessage = new Map<string, { ensembleName: string; vectorName: string }>();
    for (const { vectorSpecification, warning } of vectorDataWarnings) {
        const ensembleName =
            ensembleSet.findEnsemble(vectorSpecification.ensembleIdent)?.getDisplayName() ??
            vectorSpecification.ensembleIdent.toString();
        const vectorName = vectorSpecification.vectorName;
        warningsByMessage.set(`${vectorName} for \`${ensembleName}\`: ${warning}`, { ensembleName, vectorName });
    }
    for (const [message, { ensembleName, vectorName }] of warningsByMessage) {
        statusWriter.addWarning(message, {
            stack: VECTOR_DATA_WARNINGS_STACK,
            additionalInfo: makeVectorStatusDetails(vectorName, ensembleName),
        });
    }

    // Warning for vectors without historical data (not query error, but history vector does not exist)
    if (showHistorical) {
        for (const vectorSpec of vectorSpecifications) {
            if (!vectorSpec.hasHistoricalVector) {
                const ensembleName =
                    ensembleSet.findEnsemble(vectorSpec.ensembleIdent)?.getDisplayName() ??
                    vectorSpec.ensembleIdent.toString();
                statusWriter.addWarning(
                    `Vector ${vectorSpec.vectorName} for \`${ensembleName}\` has no historical data.`,
                    { log: true },
                );
            }
        }
    }

    // Warning for ensembles without observations
    if (showObservations) {
        for (const [ensembleIdent, observationData] of vectorObservationsQueries.ensembleVectorObservationDataMap) {
            // Unknown (null) until the ensemble's observations query has succeeded
            if (observationData.hasSummaryObservations === false) {
                const ensembleName =
                    ensembleSet.findEnsemble(ensembleIdent)?.getDisplayName() ?? ensembleIdent.toString();
                statusWriter.addWarning(`\`${ensembleName}\` has no observations.`, { log: true });
            }
        }
    }

    // Set warning for ensembles without selected parameter when coloring is enabled
    if (parameterDisplayName) {
        for (const ensemble of ensemblesWithoutParameter) {
            statusWriter.addWarning(
                `Ensemble ${ensemble.getDisplayName()} does not have parameter ${parameterDisplayName}.`,
                { log: true },
            );
        }
    }

    // Set error if delta ensembles are selected simultaneously as RAW resampling frequency (null)
    if (resampleFrequency === null) {
        const uniqueDeltaEnsembleIdents: DeltaEnsembleIdent[] = [];
        for (const vectorSpec of vectorSpecifications) {
            if (!isEnsembleIdentOfType(vectorSpec.ensembleIdent, DeltaEnsembleIdent)) continue;
            if (uniqueDeltaEnsembleIdents.some((ident) => ident.equals(vectorSpec.ensembleIdent))) continue;

            // Add for uniqueness check
            uniqueDeltaEnsembleIdents.push(vectorSpec.ensembleIdent);

            // Add error message to status writer
            const ensembleName =
                ensembleSet.findEnsemble(vectorSpec.ensembleIdent)?.getDisplayName() ??
                vectorSpec.ensembleIdent.toString();
            statusWriter.addError(
                `Delta ensembles cannot be used with RAW resampling frequency: Ensemble \`${ensembleName}\`.`,
                { log: true },
            );
        }
    }

    if (
        isTimestampDashboardControlled &&
        !effectiveTimestampUtcMs.isValidInContext &&
        !effectiveTimestampUtcMs.isLoading &&
        !effectiveTimestampUtcMs.isBlocked &&
        !effectiveTimestampUtcMs.depsHaveError
    ) {
        statusWriter.flagDashboardSettingUnavailable(
            TIME_DASHBOARD_SETTING.label,
            "The dashboard time is outside the time range of the plot data, so the time marker is not shown.",
        );
    }
}
