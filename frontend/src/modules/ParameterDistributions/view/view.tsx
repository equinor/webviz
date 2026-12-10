import React from "react";

import type { ModuleViewProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useEnsembleRealizationFilterFunc } from "@framework/WorkbenchSession";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentInfo } from "@modules/_shared/components/ContentMessage";

import type { Interfaces } from "../interfaces";
import { EnsembleMode } from "../typesAndEnums";

import { VirtualizedParameterDistributionPlot } from "./components/VirtualizedParameterDistributionPlot";
import { makeEnsembleSetParameterArray } from "./utils/ensembleSetParameterArray";
import { sortPriorPosteriorParameters } from "./utils/parameterSorting";

export function View(props: ModuleViewProps<Interfaces>) {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const independentEnsembleIdents = props.viewContext.useSettingsToViewInterfaceValue("selectedEnsembleIdents");
    const parameterIdents = props.viewContext.useSettingsToViewInterfaceValue("selectedParameterIdents");
    const visualizationType = props.viewContext.useSettingsToViewInterfaceValue("selectedVisualizationType");
    const ensembleMode = props.viewContext.useSettingsToViewInterfaceValue("ensembleMode");
    const parameterSortingMethod = props.viewContext.useSettingsToViewInterfaceValue("parameterSortingMethod");
    const priorEnsembleIdent = props.viewContext.useSettingsToViewInterfaceValue("priorEnsembleIdent");
    const posteriorEnsembleIdent = props.viewContext.useSettingsToViewInterfaceValue("posteriorEnsembleIdent");
    const showIndividualRealizationValues = props.viewContext.useSettingsToViewInterfaceValue(
        "showIndividualRealizationValues",
    );
    const showPercentilesAndMeanLines =
        props.viewContext.useSettingsToViewInterfaceValue("showPercentilesAndMeanLines");
    const histogramMode = props.viewContext.useSettingsToViewInterfaceValue("histogramMode");
    const highlightedRealization = props.viewContext.useSettingsToViewInterfaceValue("highlightedRealization");
    const ensembleSet = props.workbenchSession.getEnsembleSet();
    const filterEnsembleRealizationsFunc = useEnsembleRealizationFilterFunc(props.workbenchSession);
    let selectedEnsembleIdents: RegularEnsembleIdent[] = [];
    if (ensembleMode === EnsembleMode.INDEPENDENT) {
        selectedEnsembleIdents = independentEnsembleIdents;
    } else if (ensembleMode === EnsembleMode.PRIOR_POSTERIOR && priorEnsembleIdent && posteriorEnsembleIdent) {
        selectedEnsembleIdents = [priorEnsembleIdent, posteriorEnsembleIdent];
    }

    let ensembleSetParameterArray = makeEnsembleSetParameterArray(
        ensembleSet,
        selectedEnsembleIdents,
        parameterIdents,
        filterEnsembleRealizationsFunc,
    );

    // Null while the sort method is invalid (e.g. a prior/posterior method in independent mode) - nothing is plotted then
    if (parameterSortingMethod !== null) {
        ensembleSetParameterArray = sortPriorPosteriorParameters(ensembleSetParameterArray, parameterSortingMethod);
    }

    return (
        <div className="h-full w-full" ref={wrapperDivRef}>
            {parameterSortingMethod === null ? (
                <ContentInfo>Invalid parameter sort method.</ContentInfo>
            ) : (
                <VirtualizedParameterDistributionPlot
                    key={`param-plots-${ensembleSetParameterArray.length}`}
                    dataArr={ensembleSetParameterArray}
                    plotType={visualizationType}
                    showIndividualRealizationValues={showIndividualRealizationValues}
                    showPercentilesAndMeanLines={showPercentilesAndMeanLines}
                    histogramMode={histogramMode}
                    highlightedRealization={highlightedRealization}
                    width={wrapperDivSize.width}
                    height={wrapperDivSize.height}
                ></VirtualizedParameterDistributionPlot>
            )}
        </div>
    );
}
