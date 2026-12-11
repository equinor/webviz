import type { DeserializeStateFunction, SerializeStateFunction } from "@framework/Module";
import { setIfDefined } from "@framework/utils/atomUtils";
import { getEnsembleIdentsFromStrings } from "@framework/utils/ensembleIdentUtils";
import type { SensitivityCaseIdent } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { SENSITIVITY_CASE_IDENT_SCHEMA } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { IndexValueCriteria } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import type { InplaceVolumesIndexWithValuesAsStrings } from "@modules/_shared/jtd-schemas/definitions/InplaceVolumesIndexWithValues";
import { SchemaBuilder } from "@modules/_shared/jtd-schemas/SchemaBuilder";

import { PlotStatistic, PlotType, type InplaceVolumesPlotOptions } from "../typesAndEnums";

import {
    plotOptionsAtom,
    selectedIndexValueCriteriaAtom,
    selectedPlotStatisticsAtom,
    selectedPlotTypeAtom,
    showTableAtom,
} from "./atoms/baseAtoms";
import {
    selectedColorByAtom,
    selectedEnsembleIdentsAtom,
    selectedResultNameAtom,
    selectedIndicesWithValuesAtom,
    selectedSelectorColumnAtom,
    selectedSensitivityCasesAtom,
    selectedSubplotByAtom,
    selectedTableNamesAtom,
} from "./atoms/persistableFixableAtoms";

export type SerializedSettings = {
    ensembleIdentStrings: string[];
    tableNames: string[];
    indicesWithValues: InplaceVolumesIndexWithValuesAsStrings[];
    resultName: string | null;
    selectorColumn: string | null;
    groupBy: string;
    colorBy: string;
    plotType: PlotType;
    plotOptions: InplaceVolumesPlotOptions;
    indexValueCriteria: IndexValueCriteria;
    showTable: boolean;
    sensitivityCases?: SensitivityCaseIdent[];
    // Optional for backward compat – awaiting schema versioning (#1807)
    selectedPlotStatistics?: PlotStatistic[];
};

const schemaBuilder = new SchemaBuilder<SerializedSettings>(({ inject }) => ({
    properties: {
        ensembleIdentStrings: {
            elements: { type: "string" },
        },
        tableNames: {
            elements: { type: "string" },
        },
        indicesWithValues: {
            ...inject("InplaceVolumesIndexWithValues"),
        },
        resultName: { type: "string", nullable: true },
        selectorColumn: { type: "string", nullable: true },
        groupBy: { type: "string" },
        colorBy: { type: "string" },

        indexValueCriteria: {
            enum: Object.values(IndexValueCriteria),
        },
        plotType: {
            enum: Object.values(PlotType),
        },
        plotOptions: {
            ...inject("InplaceVolumesPlotOptions"),
        },
        showTable: { type: "boolean" },
    },
    optionalProperties: {
        sensitivityCases: {
            elements: SENSITIVITY_CASE_IDENT_SCHEMA,
        },
        // Optional for backward compat – awaiting schema versioning (#1807)
        selectedPlotStatistics: {
            elements: {
                enum: Object.values(PlotStatistic),
            },
        },
    },
}));

export const SERIALIZED_SETTINGS_SCHEMA = schemaBuilder.build();

export const serializeSettings: SerializeStateFunction<SerializedSettings> = (get) => {
    const selectedEnsembleIdentStrings = get(selectedEnsembleIdentsAtom).value.map((ident) => ident.toString());
    const indicesWithStringifiedValues = get(selectedIndicesWithValuesAtom).value.map((index) => ({
        indexColumn: index.indexColumn,
        values: index.values.map((value) => value.toString()),
    }));
    return {
        ensembleIdentStrings: selectedEnsembleIdentStrings,
        tableNames: get(selectedTableNamesAtom).value,
        indicesWithValues: indicesWithStringifiedValues,
        resultName: get(selectedResultNameAtom).value,
        selectorColumn: get(selectedSelectorColumnAtom).value,
        groupBy: get(selectedSubplotByAtom).value,
        colorBy: get(selectedColorByAtom).value,
        indexValueCriteria: get(selectedIndexValueCriteriaAtom),
        plotType: get(selectedPlotTypeAtom),
        plotOptions: get(plotOptionsAtom),
        showTable: get(showTableAtom),
        sensitivityCases: get(selectedSensitivityCasesAtom).value,
        selectedPlotStatistics: get(selectedPlotStatisticsAtom),
    };
};

export const deserializeSettings: DeserializeStateFunction<SerializedSettings> = (raw, set) => {
    const ensembleIdents = raw.ensembleIdentStrings
        ? getEnsembleIdentsFromStrings(raw.ensembleIdentStrings)
        : undefined;
    setIfDefined(set, selectedEnsembleIdentsAtom, ensembleIdents);
    setIfDefined(set, selectedResultNameAtom, raw.resultName);
    setIfDefined(set, selectedSelectorColumnAtom, raw.selectorColumn);
    setIfDefined(set, selectedSubplotByAtom, raw.groupBy);
    setIfDefined(set, selectedColorByAtom, raw.colorBy);
    setIfDefined(set, selectedIndexValueCriteriaAtom, raw.indexValueCriteria);
    setIfDefined(set, selectedIndicesWithValuesAtom, raw.indicesWithValues);
    setIfDefined(set, selectedTableNamesAtom, raw.tableNames);
    setIfDefined(set, selectedPlotTypeAtom, raw.plotType);
    setIfDefined(set, plotOptionsAtom, raw.plotOptions);
    setIfDefined(set, showTableAtom, raw.showTable);
    setIfDefined(set, selectedSensitivityCasesAtom, raw.sensitivityCases);
    setIfDefined(set, selectedPlotStatisticsAtom, raw.selectedPlotStatistics);
};
