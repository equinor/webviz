import React from "react";

import type { ModuleViewProps } from "@framework/Module";
import type { RegularEnsemble } from "@framework/RegularEnsemble";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useColorSet } from "@framework/WorkbenchSettings";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";

import type { Interfaces } from "./interfaces";
import { PvtPlotBuilder } from "./utils/PvtPlotBuilder";

export function View({ viewContext, workbenchSettings, workbenchSession }: ModuleViewProps<Interfaces>) {
    const colorSet = useColorSet(workbenchSettings);
    const statusWriter = useStatusWriter(viewContext);
    const ensembleSet = useEnsembleSet(workbenchSession);

    const selectedEnsembleIdents = viewContext.useSettingsToViewInterfaceValue("selectedEnsembleIdents");
    const selectedPvtNums = viewContext.useSettingsToViewInterfaceValue("selectedPvtNums");
    const selectedPhase = viewContext.useSettingsToViewInterfaceValue("selectedPhase");
    const selectedGroupBy = viewContext.useSettingsToViewInterfaceValue("selectedGroupBy");
    const selectedPlots = viewContext.useSettingsToViewInterfaceValue("selectedDependentVariables");
    const highlightedRealization = viewContext.useSettingsToViewInterfaceValue("highlightedRealization");
    const { pvtDataAccessor, isFetching, allQueriesFailed } =
        viewContext.useSettingsToViewInterfaceValue("pvtDataAccessorWithStatus");

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    statusWriter.setLoading(isFetching);

    let infoMessage: string | undefined;
    let errorMessage: string | undefined;

    // Ordered from lowest to highest priority, as a later message overrides an earlier one.
    // While fetching, the wrapper's blocking overlay covers the not yet available content instead.
    if (!isFetching && selectedPlots.length === 0) {
        infoMessage = "No plots selected.";
    }
    if (!isFetching && !selectedPvtNums) {
        infoMessage = "Invalid PVT number selection.";
    }
    if (!isFetching && !pvtDataAccessor) {
        infoMessage = "No PVT data to show. Check the settings.";
    }
    if (allQueriesFailed) {
        errorMessage = "Failed to load data.";
    }

    function makePlot(): React.ReactNode {
        if (!pvtDataAccessor || !selectedPvtNums || selectedPlots.length === 0) {
            return null;
        }

        const selectedEnsembles: RegularEnsemble[] = [];
        for (const ensembleIdent of selectedEnsembleIdents) {
            const ensemble = ensembleSet.findEnsemble(ensembleIdent);
            if (ensemble) {
                selectedEnsembles.push(ensemble);
            }
        }

        function makeEnsembleDisplayName(ensembleIdent: RegularEnsembleIdent): string {
            return makeDistinguishableEnsembleDisplayName(ensembleIdent, selectedEnsembles);
        }

        const pvtPlotBuilder = new PvtPlotBuilder(pvtDataAccessor, makeEnsembleDisplayName);
        pvtPlotBuilder.makeLayout(selectedPhase, selectedPlots, wrapperDivSize);
        pvtPlotBuilder.makeTraces(
            selectedPlots,
            selectedPvtNums,
            selectedPhase,
            selectedGroupBy,
            colorSet,
            highlightedRealization,
        );

        return <Plot layout={pvtPlotBuilder.makePlotLayout()} data={pvtPlotBuilder.makePlotData()} />;
    }

    return (
        <div className="h-full w-full" ref={wrapperDivRef}>
            <ContentMessageWrapper blocking={isFetching} infoMessage={infoMessage} errorMessage={errorMessage}>
                {makePlot()}
            </ContentMessageWrapper>
        </div>
    );
}
