import React from "react";

import { useAtomValue } from "jotai";

import type { VectorRealizationData_api, VectorStatisticSensitivityData_api } from "@api";
import { StatisticFunction_api } from "@api";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import type { ColorSet } from "@lib/utils/ColorSet";
import { createSensitivityColorMap } from "@modules/_shared/sensitivityColors";
import type { TimeSeriesPlotlyTrace } from "@modules/SimulationTimeSeriesSensitivity/view/utils/createTracesUtils";
import {
    createHistoryLineTrace,
    createSensitivityLegendTrace,
    createRealizationLineTraces,
    createStatisticalLineTraces,
} from "@modules/SimulationTimeSeriesSensitivity/view/utils/createTracesUtils";

import {
    selectedSensitivityNamesAtom,
    showHistoricalAtom,
    showRealizationsAtom,
    showStatisticsAtom,
    vectorSpecificationAtom,
} from "../atoms/baseAtoms";
import { highlightedRealizationAtom } from "../atoms/dashboardSettingAtoms";
import {
    historicalVectorDataQueryAtom,
    statisticalVectorSensitivityDataQueryAtom,
    vectorDataQueryAtom,
} from "../atoms/queryAtoms";

export function useTimeSeriesChartTracesDataArrayBuilder(colorSet: ColorSet): TimeSeriesPlotlyTrace[] {
    const ensembleSet = useAtomValue(EnsembleSetAtom);
    const vectorSpecification = useAtomValue(vectorSpecificationAtom);
    const selectedSensitivityNames = useAtomValue(selectedSensitivityNamesAtom);
    const showStatistics = useAtomValue(showStatisticsAtom);
    const showRealizations = useAtomValue(showRealizationsAtom);
    const showHistorical = useAtomValue(showHistoricalAtom);
    const highlightedRealization = useAtomValue(highlightedRealizationAtom);

    const vectorDataQuery = useAtomValue(vectorDataQueryAtom);
    const statisticsQuery = useAtomValue(statisticalVectorSensitivityDataQueryAtom);
    const historicalQuery = useAtomValue(historicalVectorDataQueryAtom);

    const ensemble = vectorSpecification ? ensembleSet.findEnsemble(vectorSpecification.ensembleIdent) : null;

    return React.useMemo(
        function makeTraceDataArr() {
            const traceDataArr: TimeSeriesPlotlyTrace[] = [];
            if (!ensemble || selectedSensitivityNames.length === 0) {
                return traceDataArr;
            }

            const allSensitivityNamesInEnsemble = ensemble.getSensitivities()?.getSensitivityNames().sort() ?? [];
            const sensitivitiesColorMap = createSensitivityColorMap(allSensitivityNamesInEnsemble, colorSet);
            const sensitivitiesWithStatTraces = new Set<string>();
            const sensitivitiesWithRealizationTraces = new Set<string>();

            // No highlight is active when none of the shown realizations is the highlighted one, i.e. nothing is dimmed
            const isHighlightedRealizationShown =
                highlightedRealization !== null &&
                selectedSensitivityNames.some((sensitivityName) =>
                    ensemble
                        .getSensitivities()
                        ?.getSensitivityByName(sensitivityName)
                        ?.cases.some((sensCase) => sensCase.realizations.includes(highlightedRealization)),
                ) &&
                Boolean(vectorDataQuery.data?.value?.some((vec) => vec.realization === highlightedRealization));
            const activeHighlightedRealization = isHighlightedRealizationShown ? highlightedRealization : null;

            selectedSensitivityNames.forEach((sensitivityName) => {
                const color = sensitivitiesColorMap[sensitivityName];

                // Add statistics traces
                if (showStatistics && statisticsQuery.data?.value) {
                    const matchingCases: VectorStatisticSensitivityData_api[] = statisticsQuery.data.value.filter(
                        (stat) => stat.sensitivityName === sensitivityName,
                    );
                    const traces = createStatisticalLineTraces(matchingCases, StatisticFunction_api.MEAN, color);
                    if (traces.length > 0) {
                        sensitivitiesWithStatTraces.add(sensitivityName);
                        traceDataArr.push(...traces);
                    }
                }

                // Add realization traces
                const sensitivity = ensemble.getSensitivities()?.getSensitivityByName(sensitivityName);
                if (showRealizations && vectorDataQuery.data?.value && sensitivity) {
                    for (const sensCase of sensitivity.cases) {
                        const realsToInclude = sensCase.realizations;
                        const realizationData: VectorRealizationData_api[] = vectorDataQuery.data.value.filter((vec) =>
                            realsToInclude.includes(vec.realization),
                        );
                        if (realizationData.length > 0) {
                            sensitivitiesWithRealizationTraces.add(sensitivityName);
                            const traces = createRealizationLineTraces(
                                realizationData,
                                sensitivity.name,
                                color,
                                activeHighlightedRealization ?? undefined,
                            );
                            traceDataArr.push(...traces);
                        }
                    }
                }
            });

            // Add legend traces for sensitivities that need them
            selectedSensitivityNames.forEach((sensitivityName) => {
                const color = sensitivitiesColorMap[sensitivityName];
                const hasStatTraces = sensitivitiesWithStatTraces.has(sensitivityName);
                const hasRealizationTraces = sensitivitiesWithRealizationTraces.has(sensitivityName);

                // Use solid line as long as reals are shown, dashed only when just stats
                if (hasRealizationTraces) {
                    traceDataArr.push(createSensitivityLegendTrace(sensitivityName, color, "solid"));
                } else if (hasStatTraces) {
                    traceDataArr.push(createSensitivityLegendTrace(sensitivityName, color, "dash"));
                }
            });

            // Add history
            if (historicalQuery?.data && showHistorical) {
                traceDataArr.push(createHistoryLineTrace(historicalQuery.data));
            }

            return traceDataArr;
        },
        [
            ensemble,
            selectedSensitivityNames,
            colorSet,
            highlightedRealization,
            showStatistics,
            showRealizations,
            showHistorical,
            vectorDataQuery.data,
            statisticsQuery.data,
            historicalQuery.data,
        ],
    );
}
