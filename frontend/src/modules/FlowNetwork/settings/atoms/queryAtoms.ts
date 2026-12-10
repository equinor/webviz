import { atomWithQuery } from "jotai-tanstack-query";

import { getRealizationFlowNetworkOptions } from "@api";
import { CurrentModuleLoggerAtom } from "@framework/GlobalAtoms";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";
import { withRequestLogging } from "@modules/_shared/utils/withRequestLogging";

import { selectedNodeTypesAtom, selectedResamplingFrequencyAtom } from "./baseAtoms";
import { effectiveRealizationAtom, selectedEnsembleIdentAtom } from "./persistableFixableAtoms";

export const realizationFlowNetworkQueryAtom = atomWithQuery((get) => {
    const { value: selectedEnsembleIdent, isValidInContext: ensembleIdentValid } = get(selectedEnsembleIdentAtom);
    const { value: selectedRealization, isValidInContext: realizationValid } = get(effectiveRealizationAtom);
    const selectedResamplingFrequency = get(selectedResamplingFrequencyAtom);
    const selectedNodeTypesArray = [...get(selectedNodeTypesAtom)];
    const logger = get(CurrentModuleLoggerAtom);

    const query = {
        ...withRequestLogging(
            getRealizationFlowNetworkOptions({
                query: {
                    case_uuid: selectedEnsembleIdent?.getCaseUuid() ?? "",
                    ensemble_name: selectedEnsembleIdent?.getEnsembleName() ?? "",
                    realization: selectedRealization ?? 0,
                    resampling_frequency: selectedResamplingFrequency,
                    node_type_set: selectedNodeTypesArray,
                    ...makeCacheBustingQueryParam(selectedEnsembleIdent),
                },
            }),
            logger,
            `flow network for ${selectedEnsembleIdent?.toString() ?? "unknown ensemble"}, realization ${selectedRealization ?? "unknown"}`,
        ),
        enabled: Boolean(
            selectedEnsembleIdent?.getCaseUuid() &&
            selectedEnsembleIdent?.getEnsembleName() &&
            selectedRealization !== null &&
            selectedNodeTypesArray.length > 0 &&
            ensembleIdentValid &&
            realizationValid,
        ),
    };

    return query;
});
