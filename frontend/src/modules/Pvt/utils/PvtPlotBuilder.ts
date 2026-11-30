import type { Layout, ScatterData } from "plotly.js";

import type { PvtData_api } from "@api";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import type { ColorSet } from "@lib/utils/ColorSet";
import type { Size2D } from "@lib/utils/geometry";
import type { Figure } from "@modules/_shared/Figure";
import { makeSubplots } from "@modules/_shared/Figure";

import {
    GroupBy,
    PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME,
    PhaseType,
    PressureDependentVariable,
} from "../typesAndEnums";

import type { PvtDataAccessor } from "./PvtDataAccessor";

type TracePointData = {
    ratio: number;
    pressure: number;
    dependentVariableValue: number;
};

export class PvtPlotBuilder {
    private readonly _pvtDataAccessor: PvtDataAccessor;
    private _figure: Figure | null = null;
    private _numPlots = 0;
    private readonly _makeEnsembleDisplayNameFunc: (ensemble: RegularEnsembleIdent) => string;

    constructor(
        pvtDataAccessor: PvtDataAccessor,
        makeEnsembleDisplayNameFunc: (ensemble: RegularEnsembleIdent) => string,
    ) {
        this._pvtDataAccessor = pvtDataAccessor;
        this._makeEnsembleDisplayNameFunc = makeEnsembleDisplayNameFunc;
    }

    makeLayout(phase: PhaseType, dependentVariables: readonly PressureDependentVariable[], size: Size2D): void {
        const adjustedDependentVariables = dependentVariables.filter((el) => {
            if (phase === PhaseType.WATER) {
                return el !== PressureDependentVariable.FLUID_RATIO;
            }
            return true;
        });
        this._numPlots = adjustedDependentVariables.length;
        const numRows = Math.ceil(this._numPlots / 2);
        const numCols = Math.min(this._numPlots, 2);
        const subplotTitles: string[] = [];

        const patches: Partial<Layout>[] = [];

        for (let row = 1; row <= numRows; row++) {
            for (let col = 1; col <= numCols; col++) {
                const axisIndex = (row - 1) * numCols + col;
                const titleIndex = axisIndex - 1;

                const dependentVariable = adjustedDependentVariables.at(titleIndex) ?? null;
                if (!dependentVariable) {
                    subplotTitles.push("");
                    continue;
                }
                const title = PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME[dependentVariable];
                subplotTitles.push(title);
                const xUnit = this._pvtDataAccessor.getPressureUnit();
                const yUnit = this._pvtDataAccessor.getDependentVariableUnit(dependentVariable);
                const yAxisKey = `yaxis${axisIndex}` as const;
                const patch: Partial<Layout> = { title: { text: title } };
                patch[yAxisKey] = { title: { text: `[${yUnit}]` } };

                // Last plot in vertical direction?
                const evenNumberOfPlotsAndLastRow = this._numPlots % 2 === 0 && row === numRows;
                const unevenNumberOfPlotsAndFirstRowAndLastColumn =
                    this._numPlots % 2 !== 0 && row === 1 && col === numCols;
                const unevenNumberOfPlotsAndLastRowAndFirstColumn =
                    this._numPlots % 2 !== 0 && row === numRows && col === 1;
                const lastPlotInVerticalDirection =
                    evenNumberOfPlotsAndLastRow ||
                    unevenNumberOfPlotsAndFirstRowAndLastColumn ||
                    unevenNumberOfPlotsAndLastRowAndFirstColumn;
                if (lastPlotInVerticalDirection) {
                    const xAxisKey = `xaxis${axisIndex}` as const;
                    patch[xAxisKey] = { title: { text: "Pressure [" + xUnit + "]" } };
                }

                patches.push(patch);
            }
        }

        this._figure = makeSubplots({
            width: size.width,
            height: size.height,
            numRows,
            numCols,
            sharedXAxes: false,
            sharedYAxes: false,
            showGrid: true,
            margin: { t: 30, b: 40, l: 60, r: 10 },
            subplotTitles: subplotTitles,
        });

        for (const patch of patches) {
            this._figure.updateLayout(patch);
        }
    }

    private getDependentVariableValue(
        dependentVariable: PressureDependentVariable,
        index: number,
        table: PvtData_api,
    ): number | null {
        if (index < 0 || index >= table.pressure.length) {
            return null;
        }

        let column: number[] = [];
        if (dependentVariable === PressureDependentVariable.FORMATION_VOLUME_FACTOR) {
            column = table.volumefactor;
        } else if (dependentVariable === PressureDependentVariable.VISCOSITY) {
            column = table.viscosity;
        } else if (dependentVariable === PressureDependentVariable.DENSITY) {
            column = table.density;
        } else if (dependentVariable === PressureDependentVariable.FLUID_RATIO) {
            column = table.ratio;
        }

        if (index < column.length) {
            return column[index];
        }

        return null;
    }

    makeTraces(
        dependentVariables: readonly PressureDependentVariable[],
        pvtNums: readonly number[],
        phase: PhaseType,
        colorBy: GroupBy,
        colorSet: ColorSet,
        highlightedRealization: number | null = null,
    ): void {
        const figure = this.getFigureAndAssertValidity();

        const tableCollections = this._pvtDataAccessor.getTableCollections();

        // A highlighted realization that isn't among the plotted ones highlights nothing, and dims nothing
        const activeHighlightedRealization = tableCollections.some((el) => el.realization === highlightedRealization)
            ? highlightedRealization
            : null;

        const colors = this.makeColorsArray(colorBy, colorSet, pvtNums.length, tableCollections.length);

        for (const [collectionIndex, tableCollection] of tableCollections.entries()) {
            let pvtNumIndex = 0;
            for (const table of tableCollection.tables) {
                if (pvtNums.includes(table.pvtnum) && phase === table.phase) {
                    const groupedTracesMaps = new Map<PressureDependentVariable, Map<number, TracePointData[]>>();

                    for (let i = 0; i < table.pressure.length; i++) {
                        for (const dependentVariable of dependentVariables) {
                            if (
                                phase === PhaseType.WATER &&
                                dependentVariable === PressureDependentVariable.FLUID_RATIO
                            ) {
                                continue;
                            }

                            const dependentVariableValue = this.getDependentVariableValue(dependentVariable, i, table);

                            if (dependentVariableValue === null) {
                                continue;
                            }

                            let dependentVariableMap = groupedTracesMaps.get(dependentVariable);
                            if (!dependentVariableMap) {
                                dependentVariableMap = new Map<number, TracePointData[]>();
                                groupedTracesMaps.set(dependentVariable, dependentVariableMap);
                            }

                            let groupValue = 0;
                            if (phase === PhaseType.OIL) {
                                groupValue = table.ratio[i];
                            } else if (phase === PhaseType.GAS) {
                                groupValue = table.pressure[i];
                            }

                            let tracePointDataArray = dependentVariableMap.get(groupValue);
                            if (tracePointDataArray === undefined) {
                                tracePointDataArray = [];
                                dependentVariableMap.set(groupValue, tracePointDataArray);
                            }
                            if (dependentVariable === PressureDependentVariable.FLUID_RATIO) {
                                if (tracePointDataArray.length > 0) {
                                    continue;
                                }
                            }
                            tracePointDataArray.push({
                                ratio: table.ratio[i],
                                pressure: table.pressure[i],
                                dependentVariableValue,
                            });
                        }
                    }

                    const isDimmed =
                        activeHighlightedRealization !== null &&
                        tableCollection.realization !== activeHighlightedRealization;
                    const opacity = isDimmed ? 0.2 : 1;
                    const lineWidth = activeHighlightedRealization !== null && !isDimmed ? 3 : 2;

                    let i = 0;
                    let color = colors[collectionIndex];
                    if (colorBy === GroupBy.PVT_NUM) {
                        color = colors[pvtNumIndex];
                    }

                    const legendGroupIndex = colorBy === GroupBy.PVT_NUM ? pvtNumIndex : collectionIndex;

                    for (const [dependentVariable, dependentVariableMap] of groupedTracesMaps) {
                        const row = Math.floor(i / 2) + 1;
                        const col = (i % 2) + 1;
                        const borderTracePoints: TracePointData[] = [];
                        for (const [, tracePointDataArray] of dependentVariableMap) {
                            if (tracePointDataArray.length === 0) {
                                continue;
                            }

                            const trace: Partial<ScatterData> = {
                                x: tracePointDataArray.map((el) => el.pressure),
                                y: tracePointDataArray.map((el) => el.dependentVariableValue),
                                mode: "lines+markers",
                                opacity,
                                line: {
                                    color,
                                    width: lineWidth,
                                },
                                name: "",
                                showlegend: false,
                                legendgroup: `group-${legendGroupIndex}`,
                                hovertemplate: this.makeHoverTemplate(
                                    dependentVariable,
                                    tracePointDataArray.map((el) => el.ratio),
                                    table.pvtnum,
                                    phase,
                                    tableCollection.ensembleIdent,
                                    tableCollection.realization,
                                ),
                            };

                            figure.addTrace(trace, row, col);
                            borderTracePoints.push(tracePointDataArray[0]);
                        }

                        const borderTrace: Partial<ScatterData> = {
                            x: borderTracePoints.map((el) => el.pressure),
                            y: borderTracePoints.map((el) => el.dependentVariableValue),
                            mode: "lines",
                            name: `PVTNum ${table.pvtnum}`,
                            opacity,
                            line: {
                                color,
                                width: lineWidth,
                            },
                            showlegend: false,
                            legendgroup: `group-${legendGroupIndex}`,
                            hovertemplate: "",
                        };

                        figure.addTrace(borderTrace, row, col);

                        if (
                            i === 0 &&
                            ((colorBy === GroupBy.PVT_NUM && collectionIndex === 0) ||
                                (colorBy === GroupBy.ENSEMBLE && pvtNumIndex === 0))
                        ) {
                            let traceLegendName;
                            if (colorBy === GroupBy.PVT_NUM) {
                                traceLegendName = `PVTNum - ${table.pvtnum.toString()}`;
                            } else {
                                traceLegendName = `${this._makeEnsembleDisplayNameFunc(
                                    tableCollection.ensembleIdent,
                                )} (real ${tableCollection.realization})`;
                            }

                            figure.addTrace({
                                x: [null],
                                y: [null],
                                mode: "lines+markers",
                                name: traceLegendName,
                                opacity,
                                line: {
                                    color,
                                    width: lineWidth,
                                },
                                legendgroup: `group-${legendGroupIndex}`,
                                showlegend: true,
                            });
                        }

                        i++;
                    }
                    pvtNumIndex++;
                }
            }
        }
    }

    makePlotData() {
        return this.getFigureAndAssertValidity().makeData();
    }

    makePlotLayout() {
        return this.getFigureAndAssertValidity().makeLayout();
    }

    private makeHoverTemplate(
        dependentVariable: PressureDependentVariable,
        ratios: readonly number[],
        pvtNum: number,
        phase: PhaseType,
        ensembleIdent: RegularEnsembleIdent,
        realization: number,
    ): string[] {
        const nameY = PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME[dependentVariable];
        const ensembleDisplayName = this._makeEnsembleDisplayNameFunc(ensembleIdent);

        return ratios.map((ratio) => {
            let ratioString = "";
            if (phase === PhaseType.OIL) {
                ratioString = `Rs: <b>${ratio}</b><br>`;
            } else if (phase === PhaseType.GAS) {
                ratioString = `Rv: <b>${ratio}</b><br>`;
            }
            return `Pressure: <b>%{x}</b><br>${nameY}: <b>%{y}</b><br>${ratioString}PVTNum: <b>${pvtNum}</b><br>Ensemble: <b>${ensembleDisplayName}</b> Realization: <b>${realization}</b>`;
        });
    }

    private makeColorsArray(
        colorBy: GroupBy,
        colorSet: ColorSet,
        pvtNumsLength: number,
        tableCollectionsLength: number,
    ): readonly string[] {
        const colors: string[] = [];
        colors.push(colorSet.getFirstColor());
        if (colorBy === GroupBy.PVT_NUM) {
            for (let i = 1; i < pvtNumsLength; i++) {
                colors.push(colorSet.getNextColor());
            }
        } else {
            for (let i = 1; i < tableCollectionsLength; i++) {
                colors.push(colorSet.getNextColor());
            }
        }
        return colors;
    }

    private getFigureAndAssertValidity(): Figure {
        if (!this._figure) {
            throw new Error("You have to call the `makeLayout` method first.");
        }

        return this._figure;
    }
}
