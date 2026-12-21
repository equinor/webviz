import React from "react";

import { useAtom, useAtomValue } from "jotai";

import { useApplyInitialSettingsToState } from "@framework/InitialSettings";
import type { ModuleSettingsProps } from "@framework/Module";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import type { InplaceVolumesFilterSettings } from "@framework/types/inplaceVolumesFilterSettings";
import { filterEnsembleIdentsByType } from "@framework/utils/ensembleIdentUtils";
import { useLogQueries } from "@framework/utils/queryLogging";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import { Combobox } from "@lib/components/Combobox";
import type { ComboboxItem } from "@lib/components/Combobox/types";
import type { FieldAnnotations } from "@lib/components/Setting";
import { Setting } from "@lib/components/Setting";
import { InplaceVolumesFilterComponent } from "@modules/_shared/components/InplaceVolumesFilterComponent";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import { IndexValueCriteria } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import { createHoverTextForVolume } from "@modules/_shared/InplaceVolumes/volumeStringUtils";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../interfaces";
import { PlotType, plotTypeToStringMapping } from "../typesAndEnums";

import { selectedIndexValueCriteriaAtom, selectedPlotTypeAtom } from "./atoms/baseAtoms";
import { tableDefinitionsAccessorAtom } from "./atoms/derivedAtoms";
import {
    selectedColorByAtom,
    selectedEnsembleIdentsAtom,
    selectedIndicesWithValuesAtom,
    selectedSecondResultNameAtom,
    selectedFirstResultNameAtom,
    selectedSelectorColumnAtom,
    selectedSubplotByAtom,
    selectedTableNamesAtom,
} from "./atoms/persistableFixableAtoms";
import { tableDefinitionsQueryAtom } from "./atoms/queryAtoms";
import { makeColorByOptions, makeSubplotByOptions } from "./utils/plotDimensionUtils";

const DEBOUNCE_TIME_MS = 1500;

export function Settings(props: ModuleSettingsProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const statusWriter = useStatusWriter(props.settingsContext);

    const tableDefinitionsQueryResult = useAtomValue(tableDefinitionsQueryAtom);
    const tableDefinitionsAccessor = useAtomValue(tableDefinitionsAccessorAtom);

    const [selectedEnsembleIdents, setSelectedEnsembleIdents] = useAtom(selectedEnsembleIdentsAtom);

    const [selectedTableNames, setSelectedTableNames] = useAtom(selectedTableNamesAtom);

    const [selectedSelectorColumn, setSelectedSelectorColumn] = useAtom(selectedSelectorColumnAtom);

    const [selectedIndicesWithValues, setSelectedIndicesWithValues] = useAtom(selectedIndicesWithValuesAtom);

    const [selectedFirstResultName, setSelectedFirstResultName] = useAtom(selectedFirstResultNameAtom);
    const [selectedSecondResultName, setSelectedSecondResultName] = useAtom(selectedSecondResultNameAtom);

    const [selectedSubplotBy, setSelectedSubplotBy] = useAtom(selectedSubplotByAtom);

    const [selectedColorBy, setSelectedColorBy] = useAtom(selectedColorByAtom);

    const [selectedPlotType, setSelectedPlotType] = useAtom(selectedPlotTypeAtom);
    const [selectedIndexValueCriteria, setSelectedIndexValueCriteria] = useAtom(selectedIndexValueCriteriaAtom);

    reportQueryErrors(statusWriter, tableDefinitionsQueryResult.queryResults);
    useLogQueries(props.settingsContext, tableDefinitionsQueryResult.queryResults);

    useApplyInitialSettingsToState(
        props.initialSettings,
        "selectedIndexValueCriteria",
        "string",
        setSelectedIndexValueCriteria,
    );
    function handleFilterChange(newFilter: InplaceVolumesFilterSettings) {
        setSelectedEnsembleIdents(filterEnsembleIdentsByType(newFilter.ensembleIdents, RegularEnsembleIdent));
        setSelectedTableNames(newFilter.tableNames);
        setSelectedIndicesWithValues(newFilter.indicesWithValues);
        setSelectedIndexValueCriteria(
            newFilter.allowIndicesValuesIntersection
                ? IndexValueCriteria.ALLOW_INTERSECTION
                : IndexValueCriteria.REQUIRE_EQUALITY,
        );
    }

    const resultNameOptions: ComboboxItem<string>[] = tableDefinitionsAccessor
        .getResultNamesIntersection()
        .map((name) => ({ label: name, value: name, description: createHoverTextForVolume(name) }));

    // Create selector options
    const selectorOptions: ComboboxItem<string>[] = [
        ...tableDefinitionsAccessor.getCommonSelectorColumns().map((name) => ({ label: name, value: name })),
    ];

    const subplotOptions = makeSubplotByOptions(tableDefinitionsAccessor, selectedTableNames.value);
    const colorByOptions = makeColorByOptions(
        tableDefinitionsAccessor,
        selectedSubplotBy.value,
        selectedTableNames.value,
    );
    const plotTypeOptions: ComboboxItem<PlotType>[] = [];
    for (const [type, label] of Object.entries(plotTypeToStringMapping)) {
        plotTypeOptions.push({ label, value: type as PlotType });
    }

    const selectedFirstResultNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedFirstResultNameAtom);
    const selectedSecondResultNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedSecondResultNameAtom);
    const selectedSelectorColumnAnnotations = useMakePersistableFixableAtomAnnotations(selectedSelectorColumnAtom);
    const selectedSubplotByAnnotations = useMakePersistableFixableAtomAnnotations(selectedSubplotByAtom);
    const selectedColorByAnnotations = useMakePersistableFixableAtomAnnotations(selectedColorByAtom);
    const selectedEnsembleIdentsAnnotations = useMakePersistableFixableAtomAnnotations(selectedEnsembleIdentsAtom);
    const selectedTableNamesAnnotations = useMakePersistableFixableAtomAnnotations(selectedTableNamesAtom);
    const selectedIndicesWithValuesAnnotations =
        useMakePersistableFixableAtomAnnotations(selectedIndicesWithValuesAtom);

    const plotSettings = (
        <Setting.Section title="Plot settings" defaultOpen>
            <Setting.Field label="Plot type">
                <Combobox
                    value={selectedPlotType}
                    items={plotTypeOptions}
                    onValueChange={(v) => v && setSelectedPlotType(v)}
                />
            </Setting.Field>
            <Setting.Field label="First response" annotations={selectedFirstResultNameAnnotations}>
                <Combobox
                    value={selectedFirstResultName.value}
                    items={resultNameOptions}
                    onValueChange={setSelectedFirstResultName}
                />
            </Setting.Field>

            {selectedPlotType === PlotType.BAR && (
                <Setting.Field label="Selector" annotations={selectedSelectorColumnAnnotations}>
                    <Combobox
                        value={selectedSelectorColumn.value}
                        items={selectorOptions}
                        disabled={selectedPlotType !== PlotType.BAR}
                        onValueChange={setSelectedSelectorColumn}
                    />
                </Setting.Field>
            )}

            {selectedPlotType === PlotType.SCATTER && (
                <Setting.Field label="Second response" annotations={selectedSecondResultNameAnnotations}>
                    <Combobox
                        value={selectedSecondResultName.value}
                        items={resultNameOptions}
                        disabled={selectedPlotType !== PlotType.SCATTER}
                        onValueChange={setSelectedSecondResultName}
                    />
                </Setting.Field>
            )}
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
        </Setting.Section>
    );

    const annotationsStatusWriter = useStatusWriter(props.settingsContext, { resetOnRender: false });

    const handlePanelAnnotationsChange = React.useCallback(
        function handlePanelAnnotationsChange(annotations: FieldAnnotations) {
            annotationsStatusWriter.set(
                Object.entries(annotations).flatMap(([fieldId, fieldAnnotations]) => {
                    const error = fieldAnnotations.find((annotation) => annotation.type === "error");
                    return error
                        ? [{ category: StatusCategory.ACTION_REQUIRED, key: fieldId, message: error.message }]
                        : [];
                }),
            );
        },
        [annotationsStatusWriter],
    );

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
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
                    additionalSettings={plotSettings}
                    ensembleAnnotations={selectedEnsembleIdentsAnnotations}
                    tableNamesAnnotations={selectedTableNamesAnnotations}
                    selectionAnnotations={selectedIndicesWithValuesAnnotations}
                    areCurrentlySelectedTablesComparable={tableDefinitionsAccessor.getAreTablesComparable()}
                    onChange={handleFilterChange}
                />
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
