import { useAtomValue } from "jotai";

import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";
import type { ViewContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { effectiveTimestampUtcMsAtom, isTimestampDashboardControlledAtom } from "../atoms/dashboardSettingAtoms";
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
    const effectiveTimestampUtcMs = useAtomValue(effectiveTimestampUtcMsAtom);
    const isTimestampDashboardControlled = useAtomValue(isTimestampDashboardControlledAtom);

    statusWriter.setLoading(isAnyQueryFetching);

    const queries = [vectorDataQuery, statisticalVectorSensitivityDataQuery, historicalVectorDataQuery];
    reportQueryErrors(statusWriter, queries);
    useLogQueries(viewContext, queries);

    // Warnings reported by the back-end alongside the data (de-duplicated, as both queries may report the same)
    for (const warning of new Set(vectorDataWarnings)) {
        statusWriter.addWarning(warning);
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
