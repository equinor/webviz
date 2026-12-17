import { useAtomValue } from "jotai";

import type { ViewContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { propagateAllApiErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";

import { indicesWithValuesAtom } from "../atoms/derivedAtoms";
import { aggregatedTableDataQueriesAtom } from "../atoms/queryAtoms";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

export function useMakeViewStatusWriterMessages(context: ViewContext<any>) {
    const queriesResult = useAtomValue(aggregatedTableDataQueriesAtom);
    const indicesWithValues = useAtomValue(indicesWithValuesAtom);

    const statusWriter = useStatusWriter(context);
    statusWriter.setLoading(queriesResult.isFetching);

    reportQueryErrors(statusWriter, queriesResult.);

    propagateAllApiErrorsToStatusWriter(queriesResult.errors, statusWriter);

    propagateWarningsToStatusWriter(queriesResult.warnings, statusWriter);

    for (const elm of indicesWithValues) {
        if (elm.values.length === 0) {
            statusWriter.addWarning(`Select at least one filter value for ${elm.indexColumn.valueOf()}`);
        }
    }
}
