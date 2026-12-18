import type { BarData } from "plotly.js";

import { SensitivityType } from "@framework/EnsembleSensitivities";
import { makeSubplots, type Figure } from "@modules/_shared/Figure";
import type { SensitivityColorMap } from "@modules/_shared/sensitivityColors";
import type { SensitivityResponseDataset, SensitivityResponse } from "@modules/_shared/SensitivityProcessing";
import { formatWithLargeValuePrefixes, makeLargeValuePrefixAxisFormat } from "@modules/_shared/utils/numberFormatting";
import {
    HIGHLIGHTED_BORDER_WIDTH,
    HIGHLIGHTED_POINT_SIZE,
    getIndicesOfHighlightedRealization,
    lightenColor,
} from "@modules/_shared/utils/plotly/realizationHighlight";

import { ColorBy } from "../../typesAndEnums";
import type { SensitivityDataScaler } from "../utils/sensitivityDataScaler";
import { makeTornadoBarHoverTemplate } from "../utils/tornadoBarHover";
import {
    createHighBarTrace,
    createHighRealizationPointsTrace,
    createLowBarTrace,
    createLowRealizationPointsTrace,
    createSensitivityMeanPointsTrace,
    type SelectedBar,
} from "../utils/traceUtils";

/** Fraction of white mixed into the realization points that are not highlighted */
const DIMMED_POINT_LIGHTNESS = 0.2;

export class SensitivityChartFigure {
    private _figure: Figure;
    private _scaler: SensitivityDataScaler;
    private _sensitivityColorMap: SensitivityColorMap;
    private _selectedBar: SelectedBar | null;
    private _sensitivityResponses: SensitivityResponse[];
    private _referenceAverage: number;
    private _colorBy: ColorBy;
    private _highlightedRealization: number | null;
    private _hasRealizationTraces = false;
    private _hasMeanPointTrace = false;
    private readonly _lowBarOrMonteCarloColor = "#1f77b4";
    private readonly _highBarColor = "#ff7f0e";

    constructor(
        width: number,
        height: number,
        sensitivityResponseDataset: SensitivityResponseDataset,
        sensitivityDataScaler: SensitivityDataScaler,
        sensitivityColorMap: SensitivityColorMap,
        options: {
            selectedBar?: SelectedBar | null;
            colorBy: ColorBy;
            highlightedRealization?: number | null;
        },
    ) {
        // Calculate dynamic left margin based on y-axis labels
        const maxLabelLength = Math.max(
            ...sensitivityResponseDataset.sensitivityResponses.map((s) => s.sensitivityName.length),
        );

        const dynamicLeftMargin = Math.min(200, maxLabelLength * 8 + 50);

        this._figure = makeSubplots({
            numRows: 1,
            numCols: 1,
            width: width,
            height: height,
            sharedXAxes: false,
            sharedYAxes: false,
            horizontalSpacing: 0.2,
            margin: {
                t: 20,
                r: 20,
                b: 20,
                l: dynamicLeftMargin,
            },
            showGrid: true,
        });

        this._sensitivityResponses = sensitivityResponseDataset.sensitivityResponses;
        this._referenceAverage = sensitivityResponseDataset.referenceAverage;
        this._sensitivityColorMap = sensitivityColorMap;
        this._scaler = sensitivityDataScaler;
        this._selectedBar = options.selectedBar || null;
        this._colorBy = options.colorBy;
        this._highlightedRealization = options.highlightedRealization ?? null;
    }

    private _updateLayout() {
        const xAxisRange = this._scaler.calculateXAxisRange(this._sensitivityResponses, {
            realizationPoints: this._hasRealizationTraces,
            sensitivityMeanPoints: this._hasMeanPointTrace,
        });
        const referencePosition = this._scaler.getXAxisReferencePosition();

        this._figure.updateLayout({
            barmode: "overlay",
            uirevision: "do not touch",
            ["xaxis1"]: {
                range: xAxisRange,
                ...makeLargeValuePrefixAxisFormat(xAxisRange),
            },
            shapes: [
                {
                    type: "line",
                    layer: "below",
                    line: { width: 3, color: "lightgrey" },
                    x0: referencePosition,
                    x1: referencePosition,
                    y0: 0,
                    y1: 1,
                    xref: "x",
                    yref: "paper",
                },
            ],
        } as any);
        this._figure.addAnnotation(
            {
                x: referencePosition,
                y: this._sensitivityResponses.length,
                xref: "x",
                yref: "paper",
                text: `<b>${formatWithLargeValuePrefixes(this._referenceAverage)}</b> (Ref avg)`,
                showarrow: false,
                align: "center",
            },
            1,
            1,
        );
    }

    public buildBarTraces(showLabels: boolean, isTransparent = false) {
        this._figure.addTrace(this._createLowTrace(showLabels, isTransparent));
        this._figure.addTrace(this._createHighTrace(showLabels, isTransparent));
    }
    public buildRealizationTraces() {
        this._hasRealizationTraces = true;
        const traces = [
            {
                realizations: this._getHighRealizations(),
                xValues: this._createHighRealizationsValues(),
                yLabels: this._createHighRealizationsLabels(),
                colors: this.createHighRealizationPointsColors(),
                createTrace: createHighRealizationPointsTrace,
            },
            {
                realizations: this._getLowRealizations(),
                xValues: this._createLowRealizationsValues(),
                yLabels: this._createLowRealizationsLabels(),
                colors: this.createLowRealizationPointsColors(),
                createTrace: createLowRealizationPointsTrace,
            },
        ];

        // Lightens the points instead of using opacity, as overlapping transparent points look darker
        const isHighlighting = this._highlightedRealization !== null;
        for (const { realizations, xValues, yLabels, colors, createTrace } of traces) {
            const displayColors = isHighlighting ? colors.map((c) => lightenColor(c, DIMMED_POINT_LIGHTNESS)) : colors;
            this._figure.addTrace(createTrace(xValues, yLabels, displayColors, realizations));
        }

        // The highlighted points are added last, in their original colors, to be drawn on top
        if (isHighlighting) {
            const highlighted = {
                xValues: new Array<number>(),
                yLabels: new Array<string>(),
                colors: new Array<string>(),
                realizations: new Array<number>(),
            };
            for (const { realizations, xValues, yLabels, colors } of traces) {
                for (const i of getIndicesOfHighlightedRealization(realizations, this._highlightedRealization)) {
                    highlighted.xValues.push(xValues[i]);
                    highlighted.yLabels.push(yLabels[i]);
                    highlighted.colors.push(colors[i]);
                    highlighted.realizations.push(realizations[i]);
                }
            }
            const trace = createHighRealizationPointsTrace(
                highlighted.xValues,
                highlighted.yLabels,
                highlighted.colors,
                highlighted.realizations,
            );
            this._figure.addTrace({
                ...trace,
                name: "Highlighted realization",
                marker: {
                    ...trace.marker,
                    size: HIGHLIGHTED_POINT_SIZE + HIGHLIGHTED_BORDER_WIDTH,
                    line: { color: "white", width: HIGHLIGHTED_BORDER_WIDTH },
                },
            });
        }
    }
    public buildMeanPointTrace() {
        this._hasMeanPointTrace = true;
        this._figure.addTrace(
            createSensitivityMeanPointsTrace(
                this._createSensitivityMeanValues(),
                this._createSensitivityMeanLabels(),
                this._createSensitivityMeanHoverValues(),
            ),
        );
    }
    private createSensitivitiesLowCaseColors(): string[] {
        if (this._colorBy === ColorBy.LOW_HIGH) {
            return this._sensitivityResponses.map(() => this._lowBarOrMonteCarloColor);
        }
        return this._sensitivityResponses.map((s) => this._sensitivityColorMap[s.sensitivityName]);
    }
    private createSensitivitiesHighCaseColors(): string[] {
        if (this._colorBy === ColorBy.LOW_HIGH) {
            return this._sensitivityResponses.map((sensitivity) =>
                sensitivity.sensitivityType === SensitivityType.MONTECARLO
                    ? this._lowBarOrMonteCarloColor
                    : this._highBarColor,
            );
        }
        return this._sensitivityResponses.map((s) => this._sensitivityColorMap[s.sensitivityName]);
    }
    private createLowRealizationPointsColors(): string[] {
        if (this._colorBy === ColorBy.LOW_HIGH) {
            return this._sensitivityResponses.flatMap((sensitivity) =>
                sensitivity.lowCaseRealizationValues.map(() => this._lowBarOrMonteCarloColor),
            );
        }
        return this._sensitivityResponses.flatMap((sensitivity) =>
            sensitivity.lowCaseRealizationValues.map(() => this._sensitivityColorMap[sensitivity.sensitivityName]),
        );
    }
    private createHighRealizationPointsColors(): string[] {
        if (this._colorBy === ColorBy.LOW_HIGH) {
            return this._sensitivityResponses.flatMap((sensitivity) =>
                sensitivity.highCaseRealizationValues.map(() =>
                    sensitivity.sensitivityType === SensitivityType.MONTECARLO
                        ? this._lowBarOrMonteCarloColor
                        : this._highBarColor,
                ),
            );
        }
        return this._sensitivityResponses.flatMap((sensitivity) =>
            sensitivity.highCaseRealizationValues.map(() => this._sensitivityColorMap[sensitivity.sensitivityName]),
        );
    }
    private _calculateHighXValues() {
        return this._scaler.calculateHighXValues(this._sensitivityResponses);
    }
    private _calculateLowXValues() {
        return this._scaler.calculateLowXValues(this._sensitivityResponses);
    }
    private _createHighLabel(): string[] {
        return this._sensitivityResponses.map((s) => this._computeHighLabel(s));
    }
    private _createLowLabel(): string[] {
        return this._sensitivityResponses.map((s) => this._computeLowLabel(s));
    }
    private _createHighHoverTemplates(): string[] {
        return this._sensitivityResponses.map((s) => makeTornadoBarHoverTemplate(s, "high", this._referenceAverage));
    }
    private _createLowHoverTemplates(): string[] {
        return this._sensitivityResponses.map((s) => makeTornadoBarHoverTemplate(s, "low", this._referenceAverage));
    }
    private _createSensitivityNames(): string[] {
        return this._sensitivityResponses.map((s) => s.sensitivityName);
    }
    private _createHighBase(): number[] {
        return this._scaler.createHighBase(this._sensitivityResponses);
    }
    private _createLowBase(): number[] {
        return this._scaler.createLowBase(this._sensitivityResponses);
    }
    private _createHighTrace(showLabels: boolean, isTransparent = false): Partial<BarData> {
        return createHighBarTrace({
            xValues: this._calculateHighXValues(),
            yValues: this._createSensitivityNames(),
            hoverTemplates: this._createHighHoverTemplates(),
            baseValues: this._createHighBase(),
            selectedBar: this._selectedBar,
            colors: this.createSensitivitiesHighCaseColors(),
            label: showLabels ? this._createHighLabel() : undefined,
            transparency: isTransparent ? 0.3 : 1,
        });
    }

    private _createLowTrace(showLabels: boolean, isTransparent = false): Partial<BarData> {
        return createLowBarTrace({
            xValues: this._calculateLowXValues(),
            yValues: this._createSensitivityNames(),
            hoverTemplates: this._createLowHoverTemplates(),
            baseValues: this._createLowBase(),
            selectedBar: this._selectedBar,
            colors: this.createSensitivitiesLowCaseColors(),
            label: showLabels ? this._createLowLabel() : undefined,
            transparency: isTransparent ? 0.3 : 1,
        });
    }
    private _getLowRealizations(): number[] {
        return this._sensitivityResponses.flatMap((s) => s.lowCaseRealizations);
    }
    private _getHighRealizations(): number[] {
        return this._sensitivityResponses.flatMap((s) => s.highCaseRealizations);
    }
    private _createLowRealizationsValues(): number[] {
        return this._scaler.createLowRealizationsValues(this._sensitivityResponses);
    }
    private _createLowRealizationsLabels(): string[] {
        return this._sensitivityResponses.flatMap((s) => s.lowCaseRealizationValues.map(() => s.sensitivityName));
    }
    private _createHighRealizationsValues(): number[] {
        return this._scaler.createHighRealizationsValues(this._sensitivityResponses);
    }
    private _createHighRealizationsLabels(): string[] {
        return this._sensitivityResponses.flatMap((s) => s.highCaseRealizationValues.map(() => s.sensitivityName));
    }
    private _getResponsesWithSensitivityAverage(): SensitivityResponse[] {
        return this._sensitivityResponses.filter((sensitivity) => sensitivity.sensitivityAverage !== undefined);
    }
    private _createSensitivityMeanValues(): number[] {
        return this._scaler.createSensitivityAverageValues(this._sensitivityResponses);
    }
    private _createSensitivityMeanLabels(): string[] {
        return this._getResponsesWithSensitivityAverage().map((sensitivity) => sensitivity.sensitivityName);
    }
    private _createSensitivityMeanHoverValues(): string[] {
        return this._getResponsesWithSensitivityAverage().map((sensitivity) =>
            formatWithLargeValuePrefixes(sensitivity.sensitivityAverage ?? 0),
        );
    }
    // Formatting utility methods
    private _numFormat(number: number): string {
        if (this._scaler.isRelativePercentage) {
            return `${formatWithLargeValuePrefixes(number)}%`;
        }
        return formatWithLargeValuePrefixes(number);
    }

    private _computeLowLabel(sensitivity: SensitivityResponse): string {
        const lowValue = this._scaler.calculateLowLabelValue(sensitivity);
        if (this._scaler.isAbsolute) {
            return this._numFormat(lowValue);
        }
        const highValue = this._scaler.calculateHighLabelValue(sensitivity);

        // Combine labels if they appear on the both side
        if (lowValue > 0 || highValue < 0) {
            return `${this._numFormat(lowValue)} | ${this._numFormat(highValue)}`;
        }
        return `${this._numFormat(lowValue)}`;
    }

    private _computeHighLabel(sensitivity: SensitivityResponse): string {
        const highValue = this._scaler.calculateHighLabelValue(sensitivity);
        if (this._scaler.isAbsolute) {
            return this._numFormat(highValue);
        }
        const lowValue = this._scaler.calculateLowLabelValue(sensitivity);

        // Combine labels if they appear on the both side
        if (lowValue > 0 || highValue < 0) {
            return `${this._numFormat(lowValue)} | ${this._numFormat(highValue)}`;
        }
        return `${this._numFormat(highValue)}`;
    }

    makePlotData() {
        return this._figure.makeData();
    }

    makePlotLayout() {
        this._updateLayout();
        return this._figure.makeLayout();
    }
}
