import React from "react";

import { useAtom, useAtomValue } from "jotai";
import type { Config } from "plotly.js";

import type { ModuleViewProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../interfaces";
import { dataChannelDepthAtom } from "../settings/atoms/baseAtoms";

import {
    highlightedRealizationAtom,
    responseNameAtom,
    showDepthLineAtom,
    timestampAtom,
    visualizationSettingsAtom,
    wellNameAtom,
} from "./atoms/baseAtoms";
import { rftObservationsQueriesAtom, rftRealizationDataQueriesAtom } from "./atoms/queryAtoms";
import { DepthLineOverlay } from "./components/DepthLineOverlay";
import { usePlotOverlay } from "./hooks/usePlotOverlay";
import { usePublishToDataChannels } from "./hooks/usePublishToDataChannels";
import { useRftPlotBuilder } from "./hooks/useRftPlotBuilder";
import { makeRftPlotTitle } from "./utils/createTitle";
import { makeDepthRange } from "./utils/plotData";
import { MISSING_ENSEMBLE_COLOR } from "./utils/RftPlotBuilder";

const PLOT_CONFIG: Partial<Config> = { scrollZoom: true };

export function View({ viewContext, workbenchSession }: ModuleViewProps<Interfaces>) {
    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementBoundingRect(wrapperDivRef);
    const ensembleSet = useEnsembleSet(workbenchSession);

    const { value: wellName, isValidInContext: isWellNameValid } = useAtomValue(wellNameAtom);
    const { value: responseName, isValidInContext: isResponseNameValid } = useAtomValue(responseNameAtom);
    const {
        value: timestampUtcMs,
        isValidInContext: isTimestampValid,
        isLoading: isTimestampLoading,
    } = useAtomValue(timestampAtom);
    const highlightedRealization = useAtomValue(highlightedRealizationAtom);
    const visualizationSettings = useAtomValue(visualizationSettingsAtom);
    const showDepthLine = useAtomValue(showDepthLineAtom);
    const realizationDataQueries = useAtomValue(rftRealizationDataQueriesAtom);
    const observationQueries = useAtomValue(rftObservationsQueriesAtom);
    const dataAccessor = realizationDataQueries.dataAccessor;
    const observationsData = observationQueries.observationsData;
    const isFetching = realizationDataQueries.isFetching || observationQueries.isFetching;

    const statusWriter = useStatusWriter(viewContext);
    statusWriter.setLoading(isFetching);
    reportQueryErrors(statusWriter, realizationDataQueries.queryResults);
    reportQueryErrors(statusWriter, observationQueries.queryResults);
    useLogQueries(viewContext, [...realizationDataQueries.queryResults, ...observationQueries.queryResults]);
    for (const warning of new Set(realizationDataQueries.warnings)) {
        statusWriter.addWarning(warning, { log: true });
    }

    const [dataChannelDepth, setDataChannelDepth] = useAtom(dataChannelDepthAtom);
    const depthLineOverlay = usePlotOverlay();

    const instanceTitle = makeRftPlotTitle(wellName, responseName, timestampUtcMs);

    const entries = React.useMemo(() => dataAccessor?.getEntries() ?? [], [dataAccessor]);
    const selectedEnsembles = React.useMemo(
        function resolveSelectedEnsembles() {
            const ensembleIdents = dataAccessor?.getEnsembleIdents() ?? [];
            return ensembleIdents.flatMap(function toEnsemble(ensembleIdent) {
                const ensemble = ensembleSet.findEnsemble(ensembleIdent);
                return ensemble ? [ensemble] : [];
            });
        },
        [dataAccessor, ensembleSet],
    );

    const depthRange = makeDepthRange(entries);
    // The depth atom holds the user's intent and is left untouched. When no depth is stored yet we
    // default to the middle of the current data's range. The stored depth can fall outside the current
    // data range (e.g. after switching to a well whose range excludes it). In that case we keep the
    // user's value but flag it as out of range: the line is rendered in a warning style pinned at the
    // nearest edge, and the data channel publishes no value for that depth (interpolation yields nothing
    // outside the range) rather than silently reporting a value at a different, clamped depth.
    const selectedDepth = dataChannelDepth ?? (depthRange ? (depthRange[0] + depthRange[1]) / 2 : null);
    const isDepthOutOfRange =
        depthRange !== null &&
        selectedDepth !== null &&
        (selectedDepth < depthRange[0] || selectedDepth > depthRange[1]);

    const plotContent = useRftPlotBuilder({
        dataAccessor,
        selectedEnsembles,
        wellName,
        responseName,
        timestampUtcMs,
        highlightedRealization,
        visualizationSettings,
        observationsData,
        size: wrapperDivSize,
    });

    usePublishToDataChannels(viewContext, {
        entries,
        responseName,
        dataChannelDepth: selectedDepth,
        timestampUtcMs,
        makeEnsembleDisplayName: (ensembleIdent: RegularEnsembleIdent) =>
            makeDistinguishableEnsembleDisplayName(ensembleIdent, selectedEnsembles),
        makeEnsembleColor: (ensembleIdent: RegularEnsembleIdent) => {
            const ensemble = selectedEnsembles.find(
                (candidate) => candidate.getIdent().toString() === ensembleIdent.toString(),
            );
            if (!ensemble) {
                console.error(
                    `Could not resolve color for ensemble ${ensembleIdent.toString()}: not among selected ensembles.`,
                );
                return MISSING_ENSEMBLE_COLOR;
            }
            return ensemble.getColor();
        },
        metaDependencies: [selectedEnsembles],
        isFetching,
    });

    React.useEffect(
        function updateInstanceTitle() {
            viewContext.setInstanceTitle(instanceTitle);
        },
        [instanceTitle, viewContext],
    );

    // Ordered from lowest to highest priority, as a later message overrides an earlier one.
    // While fetching, the wrapper's blocking overlay covers the not yet available content instead.
    let infoMessage: string | undefined;

    if (!isFetching && !plotContent) {
        infoMessage = "No RFT data";
    }
    if (!isTimestampLoading && (!isTimestampValid || !isWellNameValid || !isResponseNameValid)) {
        infoMessage = "Invalid selection - see the settings.";
    }
    if (!wellName || !responseName || timestampUtcMs === null) {
        infoMessage = "No RFT selection.";
    }

    return (
        <div className="relative h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <div style={{ height: wrapperDivSize.height }}>
                <ContentMessageWrapper blocking={isFetching || isTimestampLoading} infoMessage={infoMessage}>
                    {plotContent && (
                        <>
                            <Plot
                                data={plotContent.plotData}
                                layout={plotContent.layout}
                                config={PLOT_CONFIG}
                                onInitialized={depthLineOverlay.handlePlotRendered}
                                onUpdate={depthLineOverlay.handlePlotRendered}
                            />
                            {showDepthLine && (
                                <DepthLineOverlay
                                    graphDiv={depthLineOverlay.graphDiv}
                                    depth={selectedDepth}
                                    depthRange={depthRange}
                                    isOutOfRange={isDepthOutOfRange}
                                    onChange={setDataChannelDepth}
                                    revision={depthLineOverlay.revision}
                                />
                            )}
                        </>
                    )}
                </ContentMessageWrapper>
            </div>
        </div>
    );
}
