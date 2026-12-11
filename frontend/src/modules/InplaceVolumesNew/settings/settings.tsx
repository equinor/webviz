import type React from "react";

import { useAtom, useAtomValue } from "jotai";

import type { ModuleSettingsProps } from "@framework/Module";
import { useSettingsStatusWriter } from "@framework/StatusWriter";
import type { InplaceVolumesFilterSettings } from "@framework/types/inplaceVolumesFilterSettings";
import { FIXUP } from "@framework/utils/atomUtils";
import { areEnsembleIdentListsEqual } from "@framework/utils/ensembleIdentUtils";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { Banner } from "@lib/components/Banner";
import { Combobox } from "@lib/components/Combobox";
import type { ComboboxItem } from "@lib/components/Combobox/types";
import { Hidden } from "@lib/components/Hidden";
import { Setting } from "@lib/components/Setting";
import { Slider } from "@lib/components/Slider";
import { SwitchCompositions } from "@lib/components/Switch/compositions";
import { InplaceVolumesFilterComponent } from "@modules/_shared/components/InplaceVolumesFilterComponent";
import { HistogramType } from "@modules/_shared/histogram";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import {
    getSensitivityCaseOptions,
    SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE,
} from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { IndexValueCriteria } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import { FLUID_SPECIFIC_RESULT_NAMES, TableOriginKey } from "@modules/_shared/InplaceVolumes/types";
import { createHoverTextForVolume } from "@modules/_shared/InplaceVolumes/volumeStringUtils";
import { propagateAllApiErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";

import type { Interfaces } from "../interfaces";
import {
    orderPlotStatistics,
    PLOT_STATISTIC_LABELS,
    PLOT_STATISTICS_DISPLAY_ORDER,
    PlotType,
    plotTypeToStringMapping,
    type InplaceVolumesPlotOptions,
    type PlotStatistic,
} from "../typesAndEnums";
import { BarSortBy } from "../view/utils/plotly/bar";

import {
    plotOptionsAtom,
    selectedIndexValueCriteriaAtom,
    selectedPlotStatisticsAtom,
    selectedPlotTypeAtom,
    showTableAtom,
} from "./atoms/baseAtoms";
import {
    offeredSelectedIndicesWithValuesAtom,
    sensitivityModeAtom,
    tableDefinitionsAccessorAtom,
} from "./atoms/derivedAtoms";
import {
    selectedColorByAtom,
    selectedEnsembleIdentsAtom,
    selectedIndicesWithValuesAtom,
    selectedResultNameAtom,
    selectedSelectorColumnAtom,
    selectedSensitivityCasesAtom,
    selectedSubplotByAtom,
    selectedTableNamesAtom,
} from "./atoms/persistableFixableAtoms";
import { tableDefinitionsQueryAtom } from "./atoms/queryAtoms";
import { HistogramTypeInfoContent } from "./components/HistogramTypeInfoContent";
import { makeColorByOptions, makeSubplotByOptions } from "./utils/plotDimensionUtils";

const DEBOUNCE_TIME_MS = 1500;

export function Settings(props: ModuleSettingsProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const statusWriter = useSettingsStatusWriter(props.settingsContext);

    const tableDefinitionsQueryResult = useAtomValue(tableDefinitionsQueryAtom);
    const tableDefinitionsAccessor = useAtomValue(tableDefinitionsAccessorAtom);
    const sensitivityMode = useAtomValue(sensitivityModeAtom);
    const isSensitivityModeActive = sensitivityMode.kind === "active";
    const [selectedSensitivityCases, setSelectedSensitivityCases] = useAtom(selectedSensitivityCasesAtom);

    const [selectedEnsembleIdents, setSelectedEnsembleIdents] = useAtom(selectedEnsembleIdentsAtom);

    const [selectedTableNames, setSelectedTableNames] = useAtom(selectedTableNamesAtom);

    const [selectedSelectorColumn, setSelectedSelectorColumn] = useAtom(selectedSelectorColumnAtom);

    const [selectedIndicesWithValues, setSelectedIndicesWithValues] = useAtom(selectedIndicesWithValuesAtom);
    const offeredSelectedIndicesWithValues = useAtomValue(offeredSelectedIndicesWithValuesAtom);

    const [selectedFirstResultName, setSelectedFirstResultName] = useAtom(selectedResultNameAtom);
    const [selectedSubplotBy, setSelectedSubplotBy] = useAtom(selectedSubplotByAtom);

    const [selectedColorBy, setSelectedColorBy] = useAtom(selectedColorByAtom);

    const [selectedPlotType, setSelectedPlotType] = useAtom(selectedPlotTypeAtom);
    const [selectedIndexValueCriteria, setSelectedIndexValueCriteria] = useAtom(selectedIndexValueCriteriaAtom);
    const [plotOptions, setPlotOptions] = useAtom(plotOptionsAtom);
    const [selectedPlotStatistics, setSelectedPlotStatistics] = useAtom(selectedPlotStatisticsAtom);
    const [showTable, setShowTable] = useAtom(showTableAtom);

    propagateAllApiErrorsToStatusWriter(tableDefinitionsQueryResult.errors, statusWriter);

    function handleFilterChange(newFilter: InplaceVolumesFilterSettings) {
        const haveEnsemblesChanged = !areEnsembleIdentListsEqual(
            newFilter.ensembleIdents,
            selectedEnsembleIdents.value,
        );
        setSelectedEnsembleIdents(newFilter.ensembleIdents);
        setSelectedTableNames(newFilter.tableNames);
        setSelectedIndicesWithValues(newFilter.indicesWithValues);
        setSelectedIndexValueCriteria(
            newFilter.allowIndicesValuesIntersection
                ? IndexValueCriteria.ALLOW_INTERSECTION
                : IndexValueCriteria.REQUIRE_EQUALITY,
        );
        if (newFilter.sensitivityCases) {
            setSelectedSensitivityCases(newFilter.sensitivityCases);
        }
        if (haveEnsemblesChanged) {
            // Cases belong to the ensemble: fill them in for a new one instead of keeping an empty or stale selection.
            setSelectedSensitivityCases(FIXUP);
        }
    }

    const resultNameOptions: ComboboxItem<string>[] = tableDefinitionsAccessor
        .getResultNamesIntersection()
        .map((name) => {
            const isFaciesFractionWithoutFaciesIndex =
                name === "FACIES_FRACTION" &&
                !tableDefinitionsAccessor.getCommonIndicesWithValues().some((idx) => idx.indexColumn === "FACIES");
            return {
                label: name,
                value: name,
                description: isFaciesFractionWithoutFaciesIndex
                    ? "FACIES_FRACTION requires a FACIES index column; not available for the selected table(s)."
                    : createHoverTextForVolume(name),
                disabled: isFaciesFractionWithoutFaciesIndex,
            };
        });

    // Create selector options
    const selectorOptions: ComboboxItem<string>[] = [
        ...tableDefinitionsAccessor.getCommonSelectorColumns().map((name) => ({ label: name, value: name })),
    ];
    if (isSensitivityModeActive) {
        selectorOptions.push({ label: "SENSITIVITY", value: TableOriginKey.SENSITIVITY });
    }

    const subplotOptions = makeSubplotByOptions(
        tableDefinitionsAccessor,
        selectedTableNames.value,
        isSensitivityModeActive,
    );
    const colorByOptions = makeColorByOptions(
        tableDefinitionsAccessor,
        selectedSubplotBy.value,
        selectedTableNames.value,
        isSensitivityModeActive,
    );
    const plotTypeOptions: ComboboxItem<PlotType>[] = [];
    for (const [type, label] of Object.entries(plotTypeToStringMapping)) {
        plotTypeOptions.push({ label, value: type as PlotType });
    }
    const plotStatisticOptions: ComboboxItem<PlotStatistic>[] = PLOT_STATISTICS_DISPLAY_ORDER.map((statistic) => ({
        value: statistic,
        label: PLOT_STATISTIC_LABELS[statistic],
    }));

    const showFaciesFractionGroupingWarning =
        selectedFirstResultName.value === "FACIES_FRACTION" &&
        selectedSubplotBy.value !== "FACIES" &&
        selectedColorBy.value !== "FACIES";
    const requiredFluid = selectedFirstResultName.value
        ? FLUID_SPECIFIC_RESULT_NAMES[selectedFirstResultName.value]
        : undefined;
    // The offered selection - a FLUID column without an entry has never been filtered, so all fluids count as selected
    const selectedFluids =
        offeredSelectedIndicesWithValues
            .find((index) => index.indexColumn === TableOriginKey.FLUID)
            ?.values.map((value) => value.toLowerCase()) ?? [];
    const isRequiredFluidSelected = requiredFluid !== undefined && selectedFluids.includes(requiredFluid);

    const selectedFirstResultNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedResultNameAtom);
    const selectedSelectorColumnAnnotations = useMakePersistableFixableAtomAnnotations(selectedSelectorColumnAtom);
    const selectedSubplotByAnnotations = useMakePersistableFixableAtomAnnotations(selectedSubplotByAtom);
    const selectedColorByAnnotations = useMakePersistableFixableAtomAnnotations(selectedColorByAtom);
    const selectedSensitivityCasesAnnotations = useMakePersistableFixableAtomAnnotations(selectedSensitivityCasesAtom);
    const selectedEnsembleIdentsAnnotations = useMakePersistableFixableAtomAnnotations(selectedEnsembleIdentsAtom);
    const selectedTableNamesAnnotations = useMakePersistableFixableAtomAnnotations(selectedTableNamesAtom);
    const selectedIndicesWithValuesAnnotations =
        useMakePersistableFixableAtomAnnotations(selectedIndicesWithValuesAtom);

    function handleOptionChange<K extends keyof InplaceVolumesPlotOptions>(key: K) {
        return (value: InplaceVolumesPlotOptions[K]) => setPlotOptions({ ...plotOptions, [key]: value });
    }

    const plotSettings = (
        <>
            <Setting.Section title="Data Visualization" defaultOpen>
                {requiredFluid !== undefined && (
                    <Banner layoutClassName="col-span-3" tone={isRequiredFluidSelected ? "info" : "warning"}>
                        {selectedFirstResultName.value} is calculated per fluid. Data is automatically grouped by FLUID.{" "}
                        {!isRequiredFluidSelected && `Include ${requiredFluid} in the FLUID filter to see data.`}
                    </Banner>
                )}
                {showFaciesFractionGroupingWarning && (
                    <Banner layoutClassName="col-span-3" tone="warning">
                        FACIES_FRACTION is only meaningful when FACIES is used as &quot;Subplot by&quot; or &quot;Color
                        by&quot;; otherwise every fraction collapses to 1.
                    </Banner>
                )}
                <Setting.Field label="Response" annotations={selectedFirstResultNameAnnotations}>
                    <div data-testid="inplace-volumes-response-select" className="w-full">
                        <Combobox
                            value={selectedFirstResultName.value}
                            items={resultNameOptions}
                            onValueChange={setSelectedFirstResultName}
                        />
                    </div>
                </Setting.Field>

                <Setting.Field label="Subplot by" annotations={selectedSubplotByAnnotations}>
                    <Combobox
                        value={selectedSubplotBy.value}
                        items={subplotOptions}
                        onValueChange={(v) => v && setSelectedSubplotBy(v)}
                    />
                </Setting.Field>

                <Setting.Field label="Color by" annotations={selectedColorByAnnotations}>
                    <Combobox
                        value={selectedColorBy.value}
                        items={colorByOptions}
                        onValueChange={(v) => v && setSelectedColorBy(v)}
                    />
                </Setting.Field>

                <Setting.Field stacked>
                    <SwitchCompositions.WithLabel
                        label="Show statistics table below plot"
                        checked={showTable}
                        onCheckedChange={setShowTable}
                        size="small"
                    />
                </Setting.Field>
            </Setting.Section>

            <Setting.Section title="Plot Settings" defaultOpen>
                <Setting.Field label="Plot Type">
                    <Combobox
                        value={selectedPlotType}
                        items={plotTypeOptions}
                        onValueChange={(v) => v && setSelectedPlotType(v)}
                    />
                </Setting.Field>

                <Hidden hidden={selectedPlotType !== PlotType.HISTOGRAM}>
                    <Setting.Field
                        label="Histogram Type"
                        help={{ title: "Histogram Type", content: <HistogramTypeInfoContent /> }}
                    >
                        <Combobox
                            value={plotOptions.histogramType}
                            items={[
                                { label: "Stacked", value: HistogramType.Stack },
                                { label: "Grouped", value: HistogramType.Group },
                                { label: "Overlayed", value: HistogramType.Overlay },
                                { label: "Relative", value: HistogramType.Relative },
                            ]}
                            onValueChange={(v: HistogramType | null) => v && handleOptionChange("histogramType")(v)}
                        />
                    </Setting.Field>
                    <Setting.Field label="Max bins">
                        <Slider
                            value={plotOptions.histogramBins}
                            min={5}
                            step={1}
                            max={30}
                            markerLabels
                            markers={[10, 15, 20, 25]}
                            valueLabelDisplay="auto"
                            disabled={selectedPlotType !== PlotType.HISTOGRAM}
                            onValueChange={(v) => handleOptionChange("histogramBins")(v)}
                        />
                    </Setting.Field>
                </Hidden>
                <Hidden hidden={selectedPlotType !== PlotType.BAR}>
                    <Setting.Field label="Create bar for each" annotations={selectedSelectorColumnAnnotations}>
                        <Combobox
                            value={selectedSelectorColumn.value}
                            items={selectorOptions}
                            onValueChange={setSelectedSelectorColumn}
                            disabled={selectedPlotType !== PlotType.BAR}
                        />
                    </Setting.Field>
                    <Setting.Field label="Sort bars by">
                        <Combobox
                            value={plotOptions.barSortBy}
                            items={[
                                { label: "X values (Category)", value: BarSortBy.Xvalues },
                                { label: "Y values (Response)", value: BarSortBy.Yvalues },
                            ]}
                            onValueChange={(v) => v && handleOptionChange("barSortBy")(v)}
                        />
                    </Setting.Field>
                </Hidden>

                <Setting.Field stacked label="Visuals">
                    <SwitchCompositions.WithLabel
                        label="Hide plots where all values are equal"
                        checked={plotOptions.hideConstants}
                        onCheckedChange={handleOptionChange("hideConstants")}
                        size="small"
                    />
                    {[PlotType.HISTOGRAM, PlotType.BAR, PlotType.BOX, PlotType.DISTRIBUTION].includes(
                        selectedPlotType,
                    ) && (
                        <SwitchCompositions.WithLabel
                            label="Show statistical markers"
                            checked={plotOptions.showStatisticalMarkers}
                            onCheckedChange={handleOptionChange("showStatisticalMarkers")}
                            size="small"
                        />
                    )}
                    {[PlotType.HISTOGRAM, PlotType.DISTRIBUTION].includes(selectedPlotType) && (
                        <SwitchCompositions.WithLabel
                            label="Show statistical marker labels"
                            checked={plotOptions.showStatisticalLabels}
                            disabled={!plotOptions.showStatisticalMarkers}
                            size="small"
                            onCheckedChange={handleOptionChange("showStatisticalLabels")}
                        />
                    )}
                    {[PlotType.HISTOGRAM, PlotType.DISTRIBUTION, PlotType.BOX].includes(selectedPlotType) && (
                        <SwitchCompositions.WithLabel
                            label="Show realization points"
                            checked={plotOptions.showRealizationPoints}
                            onCheckedChange={handleOptionChange("showRealizationPoints")}
                            size="small"
                        />
                    )}
                    {selectedPlotType === PlotType.HISTOGRAM && (
                        <SwitchCompositions.WithLabel
                            label="Show percentage"
                            checked={plotOptions.showPercentageInHistogram}
                            onCheckedChange={handleOptionChange("showPercentageInHistogram")}
                            size="small"
                        />
                    )}
                </Setting.Field>

                <Setting.Field label="Statistics">
                    <Combobox
                        value={selectedPlotStatistics}
                        items={plotStatisticOptions}
                        multiple
                        showClearAllButton
                        disabled={selectedPlotType !== PlotType.CONVERGENCE && !plotOptions.showStatisticalMarkers}
                        placeholder="Select statistics..."
                        onValueChange={(values) => setSelectedPlotStatistics(orderPlotStatistics(values))}
                    />
                </Setting.Field>

                <Setting.Field label="Axes" stacked>
                    <SwitchCompositions.WithLabel
                        label="Shared x axis"
                        checked={plotOptions.sharedXAxis}
                        onCheckedChange={handleOptionChange("sharedXAxis")}
                        size="small"
                    />
                    <SwitchCompositions.WithLabel
                        label="Shared y axis"
                        checked={plotOptions.sharedYAxis}
                        onCheckedChange={handleOptionChange("sharedYAxis")}
                        size="small"
                    />
                </Setting.Field>
            </Setting.Section>
        </>
    );

    return (
        <Setting.ScrollArea>
            <Setting.Panel>
                <InplaceVolumesFilterComponent
                    debounceMs={DEBOUNCE_TIME_MS}
                    ensembleSet={ensembleSet}
                    settingsContext={props.settingsContext}
                    workbenchSession={props.workbenchSession}
                    syncSettingsService={props.syncSettingsService}
                    isPending={tableDefinitionsQueryResult.isLoading}
                    availableTableNames={tableDefinitionsAccessor.getTableNamesIntersection()}
                    availableIndicesWithValues={tableDefinitionsAccessor.getCommonIndicesWithValues()}
                    selectedEnsembleIdents={selectedEnsembleIdents.value}
                    selectedIndicesWithValues={selectedIndicesWithValues.value}
                    selectedTableNames={selectedTableNames.value}
                    selectedAllowIndicesValuesIntersection={
                        selectedIndexValueCriteria === IndexValueCriteria.ALLOW_INTERSECTION
                    }
                    availableSensitivityCases={
                        sensitivityMode.kind === "active"
                            ? getSensitivityCaseOptions(sensitivityMode.sensitivities)
                            : []
                    }
                    selectedSensitivityCases={selectedSensitivityCases.value}
                    sensitivityCasesAnnotations={selectedSensitivityCasesAnnotations}
                    dataAnnotations={
                        sensitivityMode.kind === "blocked"
                            ? [{ type: "error", message: SENSITIVITY_ENSEMBLE_SELECTION_BLOCKED_MESSAGE }]
                            : undefined
                    }
                    additionalSettings={plotSettings}
                    ensembleAnnotations={selectedEnsembleIdentsAnnotations}
                    tableNamesAnnotations={selectedTableNamesAnnotations}
                    selectionAnnotations={selectedIndicesWithValuesAnnotations}
                    areCurrentlySelectedTablesComparable={tableDefinitionsAccessor.getAreTablesComparable()}
                    allowDeltaEnsembles
                    onChange={handleFilterChange}
                />
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
