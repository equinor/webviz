import React from "react";

import { useAtom, useAtomValue } from "jotai";
import type { Config } from "plotly.js";

import type { ModuleViewProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { CircularProgress } from "@lib/components/CircularProgress";
import { useElementBoundingRect } from "@lib/hooks/useElementBoundingRect";
import { ContentMessage, ContentMessageType } from "@modules/_shared/components/ContentMessage/contentMessage";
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
    const realizationDataResult = useAtomValue(rftRealizationDataQueriesAtom);
    const observationsResult = useAtomValue(rftObservationsQueriesAtom);
    const dataAccessor = realizationDataResult.dataAccessor;
    const observationsData = observationsResult.observationsData;
    const isFetching = realizationDataResult.isFetching || observationsResult.isFetching;

    const statusWriter = useStatusWriter(viewContext);
    statusWriter.setLoading(isFetching);
    reportQueryErrors(statusWriter, realizationDataResult.queryResults);
    reportQueryErrors(statusWriter, observationsResult.queryResults);
    useLogQueries(viewContext, [...realizationDataResult.queryResults, ...observationsResult.queryResults]);
    for (const warning of new Set(realizationDataResult.warnings)) {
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

    function makeContent() {
        if (!wellName || !responseName || timestampUtcMs === null) {
            return <ContentMessage type={ContentMessageType.INFO}>No RFT selection.</ContentMessage>;
        }

        if (isTimestampLoading) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>
                    <CircularProgress />
                </ContentMessage>
            );
        }

        if (!isTimestampValid || !isWellNameValid || !isResponseNameValid) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>Invalid selection - see the settings.</ContentMessage>
            );
        }

        if (isFetching) {
            return (
                <ContentMessage type={ContentMessageType.INFO}>
                    <CircularProgress />
                </ContentMessage>
            );
        }

        if (!plotContent) {
            return <ContentMessage type={ContentMessageType.INFO}>No RFT data</ContentMessage>;
        }

        return (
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
        );
    }

    return (
        <div className="relative h-full w-full overflow-hidden" ref={wrapperDivRef}>
            <div style={{ height: wrapperDivSize.height }}>{makeContent()}</div>
        </div>
    );
}
