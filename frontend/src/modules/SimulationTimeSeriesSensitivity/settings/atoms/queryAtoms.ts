import { getVectorListOptions } from "@api";
import { atomWithQuery } from "@framework/utils/atomUtils";
import { makeCacheBustingQueryParam } from "@framework/utils/queryUtils";

import { selectedRegularEnsembleIdentAtom } from "./persistableFixableAtoms";

export const vectorListQueryAtom = atomWithQuery((get) => {
    const { value: selectedEnsembleIdent, isValidInContext: ensembleIdentValid } = get(
        selectedRegularEnsembleIdentAtom,
    );

    const query = {
        ...getVectorListOptions({
            query: {
                case_uuid: selectedEnsembleIdent?.getCaseUuid() ?? "",
                ensemble_name: selectedEnsembleIdent?.getEnsembleName() ?? "",
                ...makeCacheBustingQueryParam(selectedEnsembleIdent),
            },
        }),
        meta: { label: `vector list for ${selectedEnsembleIdent?.toString() ?? "unknown ensemble"}` },
        enabled:
            !!(selectedEnsembleIdent?.getCaseUuid() && selectedEnsembleIdent?.getEnsembleName()) && ensembleIdentValid,
    };

    return query;
});
