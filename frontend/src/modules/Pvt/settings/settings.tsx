import React from "react";

import { useAtom, useAtomValue } from "jotai";

import { EnsembleSelect } from "@framework/components/EnsembleSelect";
import { DashboardControlledSetting } from "@framework/DashboardSettings/components/DashboardControlledSetting";
import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import type { ModuleSettingsProps } from "@framework/Module";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useSettingsStatusWriter } from "@framework/StatusWriter";
import { useEnsembleRealizationFilterFunc, useEnsembleSet } from "@framework/WorkbenchSession";
import { ComboboxCompositions } from "@lib/components/Combobox/compositions";
import type { ComboboxItem } from "@lib/components/Combobox/types";
import { RadioCompositions } from "@lib/components/Radio/compositions";
import type { SelectOption } from "@lib/components/Select";
import { Select } from "@lib/components/Select";
import { Setting, type SettingAnnotation } from "@lib/components/Setting";
import { useAddErrorAnnotationsAsActionRequiredToStatusWriter } from "@modules/_shared/hooks/useAddStatusWriterMessages";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import { propagateAllApiErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";

import type { Interfaces } from "../interfaces";
import {
    GroupBy,
    PHASE_TO_DISPLAY_NAME,
    PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME,
    PhaseType,
    PressureDependentVariable,
} from "../typesAndEnums";

import { selectedGroupByAtom, selectedDependentVariablesAtom, selectedPhaseAtom } from "./atoms/baseAtoms";
import { availableRealizationNumbersAtom, pvtDataAccessorWithStatusAtom } from "./atoms/derivedAtoms";
import {
    selectedEnsembleIdentsAtom,
    selectedPvtNumsAtom,
    effectiveRealizationNumbersAtom,
    isRealizationDashboardControlledAtom,
    selectedRealizationNumbersAtom,
} from "./atoms/persistableFixableAtoms";
import { pvtDataQueriesAtom } from "./atoms/queryAtoms";
import { DependentVariableSelector } from "./components/DependentVariableSelector/dependentVariableSelector";

export function Settings({ workbenchSession, settingsContext }: ModuleSettingsProps<Interfaces>) {
    const statusWriter = useSettingsStatusWriter(settingsContext);
    const ensembleSet = useEnsembleSet(workbenchSession);

    const [selectedEnsembleIdents, setSelectedEnsembleIdents] = useAtom(selectedEnsembleIdentsAtom);
    const [selectedPvtNums, setSelectedPvtNums] = useAtom(selectedPvtNumsAtom);
    const [selectedRealizations, setSelectedRealizations] = useAtom(selectedRealizationNumbersAtom);
    const effectiveRealizations = useAtomValue(effectiveRealizationNumbersAtom);
    const isRealizationDashboardControlledAtomValue = useAtomValue(isRealizationDashboardControlledAtom);
    const availableRealizationNumbers = useAtomValue(availableRealizationNumbersAtom);

    const pvtDataQueries = useAtomValue(pvtDataQueriesAtom);
    const { pvtDataAccessor } = useAtomValue(pvtDataAccessorWithStatusAtom);

    const [selectedPhase, setSelectedPhase] = useAtom(selectedPhaseAtom);
    const [selectedGroupBy, setSelectedGroupBy] = useAtom(selectedGroupByAtom);
    const isRealizationDashboardControlled =
        isRealizationDashboardControlledAtomValue && selectedGroupBy === GroupBy.PVT_NUM;
    const [selectedDependentVariables, setSelectedPlots] = useAtom(selectedDependentVariablesAtom);

    const [selectedMultiEnsembleIdents, setSelectedMultiEnsembleIdents] = React.useState<RegularEnsembleIdent[]>(
        selectedEnsembleIdents.value,
    );
    const [selectedMultiRealizations, setSelectedMultiRealizations] = React.useState<number[]>(
        selectedRealizations.value,
    );
    const [selectedMultiPvtNums, setSelectedMultiPvtNums] = React.useState<number[]>(selectedPvtNums.value);

    propagateAllApiErrorsToStatusWriter(pvtDataQueries.errors, statusWriter);

    function handleEnsembleSelectionChange(ensembleIdents: RegularEnsembleIdent[]) {
        setSelectedEnsembleIdents(ensembleIdents);
        setSelectedMultiEnsembleIdents(ensembleIdents);
    }

    function handleRealizationSelectionChange(values: string[]) {
        const newRealizations = values.map((value) => parseInt(value) as number);
        setSelectedRealizations(newRealizations);
        setSelectedMultiRealizations(newRealizations);
    }

    function handlePvtNumChange(values: string[]) {
        const newPvtNums = values.map((value) => parseInt(value) as number);
        setSelectedPvtNums(newPvtNums);
        setSelectedMultiPvtNums(newPvtNums);
    }

    function handleGroupByChange(groupBy: GroupBy) {
        setSelectedGroupBy(groupBy);
        // The remembered multi-selections are only updated by the change handlers, so they miss later fixups and can
        // be empty (e.g. PVT nums not loaded yet when the settings mounted). Narrow from the current selections instead,
        // and never index into a possibly empty array - that would select `undefined`.
        if (groupBy === GroupBy.PVT_NUM) {
            setSelectedMultiEnsembleIdents(selectedEnsembleIdents.value);
            setSelectedMultiRealizations(selectedRealizations.value);
            setSelectedEnsembleIdents(selectedEnsembleIdents.value.slice(0, 1));
            setSelectedRealizations(selectedRealizations.value.slice(0, 1));
            setSelectedPvtNums(selectedMultiPvtNums.length > 0 ? selectedMultiPvtNums : selectedPvtNums.value);
        } else {
            setSelectedMultiPvtNums(selectedPvtNums.value);
            setSelectedEnsembleIdents(
                selectedMultiEnsembleIdents.length > 0 ? selectedMultiEnsembleIdents : selectedEnsembleIdents.value,
            );
            setSelectedRealizations(
                selectedMultiRealizations.length > 0 ? selectedMultiRealizations : selectedRealizations.value,
            );
            setSelectedPvtNums(selectedPvtNums.value.slice(0, 1));
        }
    }

    function handleVisualizePlotsChange(plots: string[]) {
        const orderedPlots = [
            PressureDependentVariable.FORMATION_VOLUME_FACTOR,
            PressureDependentVariable.DENSITY,
            PressureDependentVariable.VISCOSITY,
            PressureDependentVariable.FLUID_RATIO,
        ];
        setSelectedPlots(orderedPlots.filter((plot) => plots.includes(plot)));
    }

    let errorMessage = "";
    if (pvtDataQueries.allQueriesFailed) {
        errorMessage = "Failed to fetch PVT data. Make sure the selected ensemble has PVT data.";
    }

    const handlePanelAnnotationsChange = useAddErrorAnnotationsAsActionRequiredToStatusWriter(statusWriter);

    const selectedEnsemblesAnnotations = useMakePersistableFixableAtomAnnotations(selectedEnsembleIdentsAtom);
    const effectiveRealizationsAnnotations = useMakePersistableFixableAtomAnnotations(effectiveRealizationNumbersAtom);
    const selectedPvtNumsAnnotations = useMakePersistableFixableAtomAnnotations(selectedPvtNumsAtom);
    if (errorMessage) {
        selectedPvtNumsAnnotations.push({ type: "error", message: errorMessage });
    }

    // The dashboard setting reports its own invalid value while it controls the realizations. Without realizations
    // common to the ensembles (e.g. all excluded by the realization filter) no PVT data is loaded, so point at the cause.
    const hasNoAvailableRealizations =
        selectedEnsembleIdents.isValidInContext &&
        selectedEnsembleIdents.value.length > 0 &&
        availableRealizationNumbers.length === 0;
    const realizationsAnnotations: SettingAnnotation[] = [];
    if (!isRealizationDashboardControlled) {
        realizationsAnnotations.push(...effectiveRealizationsAnnotations);

        if (hasNoAvailableRealizations) {
            realizationsAnnotations.push({
                type: "warning",
                message: "No realizations available for the selected ensembles. Check the realization filter.",
            });
        }
    }

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
                <Setting.Section title="Selection" defaultOpen>
                    <Setting.Field label="Ensembles" annotations={selectedEnsemblesAnnotations} stacked>
                        <EnsembleSelect
                            ensembles={ensembleSet.getRegularEnsembleArray()}
                            ensembleRealizationFilterFunction={useEnsembleRealizationFilterFunc(workbenchSession)}
                            onChange={handleEnsembleSelectionChange}
                            value={selectedEnsembleIdents.value}
                            size={3}
                            multiple={selectedGroupBy === GroupBy.ENSEMBLE}
                            showQuickSelectButtons
                        />
                    </Setting.Field>
                    <Setting.Field
                        label="Group by"
                        stacked
                        help={{
                            title: "Group by",
                            content: (
                                <>
                                    <p>
                                        Select how to group the data for visualization. Each group is represented by a
                                        different color.
                                    </p>
                                    <ul className="pl-md pt-xs gap-y-2xs flex list-disc flex-col">
                                        <li>
                                            <strong>Ensemble:</strong> Colors data by ensemble. You can select multiple
                                            ensembles and realizations but only one PVT number.
                                        </li>
                                        <li>
                                            <strong>PVTNum:</strong> Colors data by PVT number. You can select multiple
                                            PVT numbers but only one realization and one ensemble.
                                        </li>
                                    </ul>
                                </>
                            ),
                        }}
                    >
                        <RadioCompositions.GroupWithLabels
                            options={[
                                { label: "Ensemble", value: GroupBy.ENSEMBLE },
                                { label: "PVTNum", value: GroupBy.PVT_NUM },
                            ]}
                            value={selectedGroupBy}
                            onValueChange={handleGroupByChange}
                            layout="horizontal"
                            size="small"
                        />
                    </Setting.Field>
                    <DashboardControlledSetting
                        label={selectedGroupBy === GroupBy.ENSEMBLE ? "Realizations" : "Realization"}
                        value={effectiveRealizations.value[0] ?? null}
                        isValueValidHere={effectiveRealizations.isValidInContext}
                        controlledBy={REALIZATION_DASHBOARD_SETTING}
                        isControlled={isRealizationDashboardControlled}
                    >
                        {function renderRealizationsField(label, wrapSetting) {
                            return (
                                <Setting.Field label={label} annotations={realizationsAnnotations} stacked>
                                    {wrapSetting(
                                        <Select
                                            options={makeRealizationOptions(availableRealizationNumbers)}
                                            value={effectiveRealizations.value.map((el) => el.toString())}
                                            onValueChange={handleRealizationSelectionChange}
                                            size={5}
                                            multiple={selectedGroupBy === GroupBy.ENSEMBLE}
                                            showQuickSelectButtons
                                        />,
                                    )}
                                </Setting.Field>
                            );
                        }}
                    </DashboardControlledSetting>
                    <Setting.Field
                        label="PVT Num"
                        annotations={selectedPvtNumsAnnotations}
                        loadingOverlay={selectedPvtNums.isLoading}
                        errorOverlay={selectedPvtNums.depsHaveError ? "Could not be loaded." : undefined}
                        stacked
                    >
                        <Select
                            options={makePvtNumOptions(pvtDataAccessor?.getUniquePvtNums() || [])}
                            value={selectedPvtNums.value.map((el) => el.toString())}
                            onValueChange={handlePvtNumChange}
                            size={5}
                            multiple={selectedGroupBy === GroupBy.PVT_NUM}
                            showQuickSelectButtons
                        />
                    </Setting.Field>
                    <Setting.Field label="Phase">
                        <ComboboxCompositions.WithBrowseButtons
                            items={makePhaseItems()}
                            value={selectedPhase}
                            onValueChange={(val) => val !== null && setSelectedPhase(val)}
                        />
                    </Setting.Field>
                </Setting.Section>
                <Setting.Section title="Visualization" defaultOpen>
                    <Setting.Field label="Show plot for" stacked>
                        <DependentVariableSelector
                            dependentVariables={makeDependentVariableOptions(selectedPhase)}
                            value={selectedDependentVariables}
                            onChange={handleVisualizePlotsChange}
                        />
                    </Setting.Field>
                </Setting.Section>
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}

function makePvtNumOptions(pvtNums: number[]): SelectOption[] {
    return pvtNums.map((pvtNum) => ({ label: pvtNum.toString(), value: pvtNum.toString() }));
}

function makePhaseItems(): ComboboxItem<PhaseType>[] {
    return Object.values(PhaseType).map((phase: PhaseType) => {
        return { value: phase, label: PHASE_TO_DISPLAY_NAME[phase] };
    });
}

function makeDependentVariableOptions(phaseType: PhaseType): PressureDependentVariable[] {
    const plots: PressureDependentVariable[] = [];

    for (const variable of Object.keys(PRESSURE_DEPENDENT_VARIABLE_TO_DISPLAY_NAME)) {
        if (variable === PressureDependentVariable.FLUID_RATIO && phaseType === PhaseType.WATER) {
            continue;
        }
        plots.push(variable as PressureDependentVariable);
    }

    return plots;
}

function makeRealizationOptions(realizations: number[]): SelectOption[] {
    return realizations.map((realization) => ({ label: realization.toString(), value: realization.toString() }));
}
