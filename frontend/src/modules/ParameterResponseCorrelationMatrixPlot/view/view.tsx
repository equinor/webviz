import React from "react";

import { ParameterIdent } from "@framework/EnsembleParameters";
import type { EnsembleSet } from "@framework/EnsembleSet";
import type { ModuleViewProps } from "@framework/Module";
import { useStatusWriter } from "@framework/StatusWriter";
import { KeyKind } from "@framework/types/dataChannnel";
import type { ChannelReceiverChannelContent } from "@framework/types/dataChannnel";
import { useContinuousColorScale } from "@framework/WorkbenchSettings";
import { useElementSize } from "@lib/hooks/useElementSize";
import { ColorScaleGradientType } from "@lib/utils/ColorScale";
import { ContentMessageWrapper } from "@modules/_shared/components/ContentMessageWrapper";
import { Plot } from "@modules/_shared/components/Plot";
import { getVaryingNumericParameters } from "@modules/_shared/parameterUtils";
import type { ResponseData } from "@modules/_shared/rankParameter";
import type { CorrelationDataItem } from "@modules/_shared/utils/math/correlationMatrix";
import {
    createPearsonCorrelationMatrix,
    filterCorrelationMatrixByRowAndColumnThresholds,
} from "@modules/_shared/utils/math/correlationMatrix";

import type { Interfaces } from "../interfaces";
import { MAX_NUMBER_OF_PARAMETERS_IN_MATRIX, PlotType } from "../typesAndEnums";

import { ParameterCorrelationMatrixFigure } from "./utils/parameterCorrelationMatrixFigure";
import { createResponseParameterCorrelationMatrix } from "./utils/parameterCorrelationMatrixUtils";

const MAX_NUM_PLOTS = 12;

type ContentMessages = {
    error?: string;
    warning?: string;
    actionRequired?: string;
};

export function View({ viewContext, workbenchSession, workbenchSettings }: ModuleViewProps<Interfaces>) {
    const parameterIdents = viewContext.useSettingsToViewInterfaceValue("parameterIdents");
    const plotType = viewContext.useSettingsToViewInterfaceValue("plotType");
    const showLabels = viewContext.useSettingsToViewInterfaceValue("showLabels");
    const fixedColorRange = viewContext.useSettingsToViewInterfaceValue("fixedColorRangeEnabled");
    const correlationThreshold = viewContext.useSettingsToViewInterfaceValue("correlationThreshold");
    const hideIndividualCells = viewContext.useSettingsToViewInterfaceValue("hideIndividualCells");
    const filterColumns = viewContext.useSettingsToViewInterfaceValue("filterColumns");
    const filterRows = viewContext.useSettingsToViewInterfaceValue("filterRows");
    const ensembleSet = workbenchSession.getEnsembleSet();

    const statusWriter = useStatusWriter(viewContext);

    const wrapperDivRef = React.useRef<HTMLDivElement>(null);
    const wrapperDivSize = useElementSize(wrapperDivRef);

    const colorScale = useContinuousColorScale(workbenchSettings, {
        gradientType: ColorScaleGradientType.Diverging,
    });
    const colorScaleWithGradient = React.useMemo(() => colorScale.getPlotlyColorScale(), [colorScale]);

    const receiverResponses = [
        viewContext.useChannelReceiver({
            receiverIdString: "channelResponse",
            expectedKindsOfKeys: [KeyKind.REALIZATION],
        }),
        viewContext.useChannelReceiver({
            receiverIdString: "channelResponse2",
            expectedKindsOfKeys: [KeyKind.REALIZATION],
        }),
        viewContext.useChannelReceiver({
            receiverIdString: "channelResponse3",
            expectedKindsOfKeys: [KeyKind.REALIZATION],
        }),
    ];

    statusWriter.setLoading(receiverResponses.some((r) => r.isPending));

    const usedChannels = receiverResponses.filter((response) => response.channel);
    const usedChannelsWithoutData = usedChannels.filter((response) => response.channel?.contents.length === 0);
    if (usedChannelsWithoutData.length > 0 && usedChannelsWithoutData.length < usedChannels.length) {
        statusWriter.addWarning(
            `Some channels have no data: ${usedChannelsWithoutData.map((response) => response.displayName).join(", ")}`,
        );
    }

    const receiverRevisionKey = receiverResponses.map((response) => response.revisionNumber).join(",");

    const { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames } = React.useMemo(
        function groupResponsesPerEnsemble() {
            const receiveResponsesPerEnsembleIdent = new Map<
                string,
                ChannelReceiverChannelContent<KeyKind.REALIZATION[]>[]
            >();
            const skippedEnsembleNames: string[] = [];
            const contentMessages: ContentMessages = {};

            if (usedChannels.length === 0) {
                contentMessages.actionRequired =
                    "Data channel required for use. Add a module supporting data channels to the dashboard and connect its response channels to this module.";
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }
            if (parameterIdents.length === 0) {
                contentMessages.warning =
                    "No parameters selected or available. Please select parameters in the settings pane. " +
                    "If parameters are selected but not available, ensure that the connected ensembles have numeric and varying parameters.";
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }
            if (parameterIdents.length > MAX_NUMBER_OF_PARAMETERS_IN_MATRIX) {
                contentMessages.warning =
                    `Too many parameters selected. Please select ${MAX_NUMBER_OF_PARAMETERS_IN_MATRIX} or fewer ` +
                    "parameters to display the correlation matrix.";
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }
            if (usedChannelsWithoutData.length === usedChannels.length) {
                contentMessages.warning = "No data received on any of the channels.";
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }

            for (const response of usedChannels) {
                for (const content of response.channel?.contents ?? []) {
                    const ensembleIdentString = content.metaData.ensembleIdentString;
                    if (!receiveResponsesPerEnsembleIdent.has(ensembleIdentString)) {
                        receiveResponsesPerEnsembleIdent.set(ensembleIdentString, []);
                    }
                    receiveResponsesPerEnsembleIdent.get(ensembleIdentString)?.push(content);
                }
            }

            const ensembleIdentStrings = Array.from(receiveResponsesPerEnsembleIdent.keys());
            if (ensembleIdentStrings.some((identString) => !ensembleSet.findEnsembleByIdentString(identString))) {
                contentMessages.error =
                    "Invalid ensemble detected in the data channel. Unable to compute parameter correlations.";
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }
            if (ensembleIdentStrings.length > MAX_NUM_PLOTS) {
                contentMessages.warning = `Too many plots to display. Due to performance limitations, the number of plots is limited to ${MAX_NUM_PLOTS}.`;
                return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
            }

            // Ensembles without varying numeric parameters are left out, so every remaining one has a plot
            for (const ensembleIdentString of ensembleIdentStrings) {
                const ensemble = ensembleSet.findEnsembleByIdentString(ensembleIdentString);
                if (ensemble && !getVaryingNumericParameters(ensemble)) {
                    skippedEnsembleNames.push(ensemble.getDisplayName());
                    receiveResponsesPerEnsembleIdent.delete(ensembleIdentString);
                }
            }
            if (receiveResponsesPerEnsembleIdent.size === 0) {
                contentMessages.warning =
                    "No parameter correlations to show: none of the ensembles has varying numeric parameters.";
            }

            return { contentMessages, receiveResponsesPerEnsembleIdent, skippedEnsembleNames };
        },
        // The channel objects are recreated every render, so the revision numbers track changes to their data
        // eslint-disable-next-line @eslint-react/exhaustive-deps
        [receiverRevisionKey, ensembleSet, parameterIdents],
    );

    if (contentMessages.error) {
        statusWriter.addError(contentMessages.error, { log: true });
    }
    if (skippedEnsembleNames.length > 0) {
        statusWriter.addWarning(
            `Ensembles without varying numeric parameters are not shown: ${skippedEnsembleNames.join(", ")}`,
            { log: true },
        );
    }

    const content = React.useMemo(
        function makeContent() {
            if (
                contentMessages.error ||
                contentMessages.actionRequired ||
                contentMessages.warning ||
                receiveResponsesPerEnsembleIdent.size === 0
            ) {
                return null;
            }

            const numContents = receiveResponsesPerEnsembleIdent.size;
            const numCols = Math.floor(Math.sqrt(numContents));
            const numRows = Math.ceil(numContents / numCols);
            const figure = new ParameterCorrelationMatrixFigure({
                wrapperDivSize,
                plotType,
                numCols,
                numRows,
                showLabels,
                fixedColorRange,
            });
            fillParameterCorrelationMatrixFigure(
                figure,
                parameterIdents,
                colorScaleWithGradient,
                numContents,
                ensembleSet,
                receiveResponsesPerEnsembleIdent,
                plotType,
                { threshold: correlationThreshold, hideIndividualCells, filterColumns, filterRows },
            );
            return <Plot layout={figure.makePlotLayout()} data={figure.makePlotData()} />;
        },
        [
            contentMessages,
            receiveResponsesPerEnsembleIdent,
            wrapperDivSize,
            plotType,
            showLabels,
            fixedColorRange,
            parameterIdents,
            colorScaleWithGradient,
            ensembleSet,
            correlationThreshold,
            hideIndividualCells,
            filterColumns,
            filterRows,
        ],
    );

    return (
        <div className="h-full w-full" ref={wrapperDivRef}>
            <ContentMessageWrapper
                errorMessage={contentMessages.error}
                actionRequiredMessage={contentMessages.actionRequired}
                warningMessage={contentMessages.warning}
            >
                {content}
            </ContentMessageWrapper>
        </div>
    );
}

type CorrelationSettings = {
    threshold: number | null;
    hideIndividualCells: boolean;
    filterColumns: boolean;
    filterRows: boolean;
};

function fillParameterCorrelationMatrixFigure(
    figure: ParameterCorrelationMatrixFigure,
    parameterIdents: ParameterIdent[],
    colorScaleWithGradient: [number, string][],
    numContents: number,
    ensembleSet: EnsembleSet,
    receiveResponsesPerEnsembleIdent: Map<string, ChannelReceiverChannelContent<KeyKind.REALIZATION[]>[]>,
    plotType: PlotType,
    correlationSettings: CorrelationSettings,
): void {
    const numRows = figure.numRows();
    const numCols = figure.numColumns();
    const { threshold, hideIndividualCells, filterColumns, filterRows } = correlationSettings;
    const filterCutoff = hideIndividualCells && threshold ? threshold : null;
    const columnCutoff = filterColumns ? threshold : null;
    const rowCutoff = filterRows ? threshold : null;
    // Each ensemble and plot all the correlations
    let cellIndex = 0;
    for (let rowIndex = 0; rowIndex < numRows; rowIndex++) {
        for (let colIndex = 0; colIndex < numCols; colIndex++) {
            if (cellIndex >= numContents) {
                break;
            }
            const ensembleReceiverChannelContents = Array.from(receiveResponsesPerEnsembleIdent.values())[cellIndex];
            const ensembleIdentString = Array.from(receiveResponsesPerEnsembleIdent.keys())[cellIndex];

            const ensemble = ensembleSet.findEnsembleByIdentString(ensembleIdentString);
            const fullParameterArr = ensemble ? getVaryingNumericParameters(ensemble) : null;
            if (!ensemble || !fullParameterArr) {
                cellIndex++;
                continue;
            }
            const selectedParameterArr = fullParameterArr.filter((param) => {
                const currentParamIdent = ParameterIdent.fromNameAndGroup(param.name, param.groupName);
                return parameterIdents.some((ident) => ident.equals(currentParamIdent));
            });

            const responseDataArr: ResponseData[] = ensembleReceiverChannelContents.map((content) => {
                return {
                    realizations: content.dataArray.map((dataPoint) => dataPoint.key as number),
                    values: content.dataArray.map((dataPoint) => dataPoint.value as number),
                    displayName: content.displayName,
                };
            });
            const responseItems: CorrelationDataItem[] = responseDataArr.map((r) => ({
                name: r.displayName,
                values: r.values,
                realizations: r.realizations,
            }));
            const parameterItems: CorrelationDataItem[] = selectedParameterArr.map((param) => ({
                name: param.name,
                values: param.values,
                realizations: param.realizations,
            }));
            if (plotType === PlotType.FullMirroredMatrix) {
                const corr = createPearsonCorrelationMatrix([...responseItems, ...parameterItems], filterCutoff);
                const filteredCorr = filterCorrelationMatrixByRowAndColumnThresholds(corr, rowCutoff, columnCutoff);

                figure.addFullMirroredCorrelationMatrixTrace({
                    data: filteredCorr,
                    colorScaleWithGradient,
                    row: rowIndex + 1,
                    column: colIndex + 1,
                    cellIndex,
                    title: ensemble.getDisplayName(),
                });
            }
            if (plotType === PlotType.FullTriangularMatrix) {
                const corr = createPearsonCorrelationMatrix([...responseItems, ...parameterItems], filterCutoff);
                const filteredCorr = filterCorrelationMatrixByRowAndColumnThresholds(corr, rowCutoff, columnCutoff);

                figure.addFullTriangularCorrelationMatrixTrace({
                    data: filteredCorr,
                    colorScaleWithGradient,
                    row: rowIndex + 1,
                    column: colIndex + 1,
                    cellIndex,
                    title: ensemble.getDisplayName(),
                });
            }
            if (plotType === PlotType.ParameterResponseMatrix) {
                const corr = createResponseParameterCorrelationMatrix(responseItems, parameterItems, filterCutoff);
                const filteredCorr = filterCorrelationMatrixByRowAndColumnThresholds(corr, rowCutoff, columnCutoff);
                figure.addParameterResponseMatrixTrace({
                    data: filteredCorr,
                    colorScaleWithGradient,
                    row: rowIndex + 1,
                    column: colIndex + 1,
                    cellIndex,
                    title: ensemble.getDisplayName(),
                });
            }

            cellIndex++;
        }
    }
}
