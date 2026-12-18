import { useAtomValue } from "jotai";

import type { ViewContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { isAnyQueryFetchingAtom } from "../atoms/derivedAtoms";
import {
    historicalVectorDataQueryAtom,
    statisticalVectorSensitivityDataQueryAtom,
    vectorDataQueryAtom,
    vectorDataWarningsAtom,
} from "../atoms/queryAtoms";

export function useMakeViewStatusWriterMessages(viewContext: ViewContext<Interfaces>) {
    const statusWriter = useStatusWriter(viewContext);
    const vectorDataQuery = useAtomValue(vectorDataQueryAtom);
    const statisticalVectorSensitivityDataQuery = useAtomValue(statisticalVectorSensitivityDataQueryAtom);
    const historicalVectorDataQuery = useAtomValue(historicalVectorDataQueryAtom);
    const vectorDataWarnings = useAtomValue(vectorDataWarningsAtom);
    const isAnyQueryFetching = useAtomValue(isAnyQueryFetchingAtom);

    statusWriter.setLoading(isAnyQueryFetching);

    const queries = [vectorDataQuery, statisticalVectorSensitivityDataQuery, historicalVectorDataQuery];
    reportQueryErrors(statusWriter, queries);
    useLogQueries(viewContext, queries);

    // Warnings reported by the back-end alongside the data (de-duplicated, as both queries may report the same)
    for (const warning of new Set(vectorDataWarnings)) {
        statusWriter.addWarning(warning);
    }
}
