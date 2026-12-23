import { getVectorListOptions } from "@api";
import { EnsembleSetAtom } from "@framework/GlobalAtoms";
import { atomWithQuery } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";

import { selectedRegularEnsembleIdentAtom } from "./persistableFixableAtoms";

export const vectorListQueryAtom = atomWithQuery((get) => {
    const { value: selectedEnsembleIdent, isValidInContext: ensembleIdentValid } = get(
        selectedRegularEnsembleIdentAtom,
    );

    const ensembleSet = get(EnsembleSetAtom);
    const ensembleDisplayName = selectedEnsembleIdent
        ? (ensembleSet.findEnsemble(selectedEnsembleIdent)?.getDisplayName() ?? selectedEnsembleIdent.toString())
        : "unknown ensemble";

    const query = {
        ...getVectorListOptions({
            query: {
                case_uuid: selectedEnsembleIdent?.getCaseUuid() ?? "",
                ensemble_name: selectedEnsembleIdent?.getEnsembleName() ?? "",
                ...makeCacheBustingQueryParam(selectedEnsembleIdent),
            },
        }),
        meta: { label: `vector list for ${ensembleDisplayName}` },
        enabled:
            !!(selectedEnsembleIdent?.getCaseUuid() && selectedEnsembleIdent?.getEnsembleName()) && ensembleIdentValid,
    };

    return query;
});
