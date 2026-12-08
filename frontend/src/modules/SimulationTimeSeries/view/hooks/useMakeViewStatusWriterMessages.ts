import { useAtomValue } from "jotai";

import type { DeltaEnsemble } from "@framework/DeltaEnsemble";
import { DeltaEnsembleIdent } from "@framework/DeltaEnsembleIdent";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { ViewContext } from "@framework/ModuleContext";
import type { RegularEnsemble } from "@framework/RegularEnsemble";
import { useStatusWriter } from "@framework/StatusWriter";
import { isEnsembleIdentOfType } from "@framework/utils/ensembleIdentUtils";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import {
    resampleFrequencyAtom,
    showHistoricalAtom,
    showObservationsAtom,
    vectorSpecificationsAtom,
} from "../atoms/baseAtoms";
import { queryIsFetchingAtom } from "../atoms/derivedAtoms";
import {
    vectorObservationsQueriesAtom,
    regularEnsembleHistoricalVectorDataQueriesAtom,
    vectorDataQueriesAtom,
    vectorDataWarningsAtom,
    vectorStatisticsWarningsAtom,
    vectorStatisticsQueriesAtom,
} from "../atoms/queryAtoms";

export function useMakeViewStatusWriterMessages(
    viewContext: ViewContext<Interfaces>,
    parameterDisplayName: string | null,
    ensemblesWithoutParameter: (RegularEnsemble | DeltaEnsemble)[],
) {
    // Request failures and back-end warnings, which `withRequestLogging()` already logs
    const requestsStatusWriter = useStatusWriter(viewContext, { groupKey: ["requests"] });
    // Statuses computed in this module
    const statusWriter = useStatusWriter(viewContext, { groupKey: ["data"], log: true });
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

    requestsStatusWriter.setLoading(isQueryFetching);

    // Query errors
    reportQueryErrors(requestsStatusWriter, vectorRealizationsQueries);
    reportQueryErrors(requestsStatusWriter, vectorStatisticsQueries);
    reportQueryErrors(requestsStatusWriter, vectorHistoricalQueries.queryResults);
    reportQueryErrors(requestsStatusWriter, vectorObservationsQueries.queryResults);

    // Warnings reported by the back-end alongside the realization data
    // Realization and statistics queries can report the same warning, so de-duplicate the messages
    const warningMessages = new Set<string>();
    for (const { vectorSpecification, warning } of vectorDataWarnings) {
        const ensembleName =
            ensembleSet.findEnsemble(vectorSpecification.ensembleIdent)?.getDisplayName() ??
            vectorSpecification.ensembleIdent.toString();
        warningMessages.add(`${vectorSpecification.vectorName} for \`${ensembleName}\`: ${warning}`);
    }
    warningMessages.forEach((message) => requestsStatusWriter.addWarning(message));

    // Warning for vectors without historical data (not query error, but history vector does not exist)
    if (showHistorical) {
        for (const vectorSpec of vectorSpecifications) {
            if (!vectorSpec.hasHistoricalVector) {
                const ensembleName =
                    ensembleSet.findEnsemble(vectorSpec.ensembleIdent)?.getDisplayName() ??
                    vectorSpec.ensembleIdent.toString();
                statusWriter.addWarning(
                    `Vector ${vectorSpec.vectorName} for \`${ensembleName}\` has no historical data.`,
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
                statusWriter.addWarning(`\`${ensembleName}\` has no observations.`);
            }
        }
    }

    // Set warning for ensembles without selected parameter when coloring is enabled
    if (parameterDisplayName) {
        for (const ensemble of ensemblesWithoutParameter) {
            statusWriter.addWarning(
                `Ensemble ${ensemble.getDisplayName()} does not have parameter ${parameterDisplayName}.`,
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
            );
        }
    }
}
