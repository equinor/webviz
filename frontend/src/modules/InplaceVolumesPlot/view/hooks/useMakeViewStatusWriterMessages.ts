import { useAtomValue } from "jotai";

import type { ViewContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { propagateWarningsToStatusWriter } from "@modules/_shared/utils/propagateWarningsToStatusWriter";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";
import type { Interfaces } from "@modules/InplaceVolumesPlot/interfaces";

import { indicesWithValuesAtom } from "../atoms/derivedAtoms";
import { aggregatedTableDataQueriesAtom } from "../atoms/queryAtoms";

export function useMakeViewStatusWriterMessages(context: ViewContext<Interfaces>) {
    const queriesResult = useAtomValue(aggregatedTableDataQueriesAtom);
    const indicesWithValues = useAtomValue(indicesWithValuesAtom);

    const statusWriter = useStatusWriter(context);
    statusWriter.setLoading(queriesResult.isFetching);

    reportQueryErrors(statusWriter, queriesResult.queryResults);
    propagateWarningsToStatusWriter(queriesResult.warnings, statusWriter);

    useLogQueries(context, queriesResult.queryResults);

    for (const elm of indicesWithValues) {
        if (elm.values.length === 0) {
            statusWriter.addWarning(`Select at least one filter value for ${elm.indexColumn.valueOf()}`);
        }
    }
}
