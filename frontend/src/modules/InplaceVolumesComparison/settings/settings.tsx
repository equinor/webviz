import React from "react";

import { useAtom, useAtomValue } from "jotai";

import { EnsembleDropdown } from "@framework/components/EnsembleDropdown";
import type { EnsembleSensitivities } from "@framework/EnsembleSensitivities";
import type { ModuleSettingsProps } from "@framework/Module";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { useStatusWriter } from "@framework/StatusWriter";
import { FIXUP } from "@framework/utils/atomUtils";
import { useLogQueries } from "@framework/utils/queryLogging";
import { useEnsembleRealizationFilterFunc, useEnsembleSet } from "@framework/WorkbenchSession";
import { Combobox } from "@lib/components/Combobox";
import type { ComboboxItem } from "@lib/components/Combobox/types";
import { Select } from "@lib/components/Select";
import type { FieldAnnotations, SettingAnnotation } from "@lib/components/Setting";
import { Setting } from "@lib/components/Setting";
import { SwitchCompositions } from "@lib/components/Switch/compositions";
import { useMakePersistableFixableAtomAnnotations } from "@modules/_shared/hooks/useMakePersistableFixableAtomAnnotations";
import type { SensitivityCaseIdent } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { getSensitivityCaseOptions, makeSensitivityCaseKey } from "@modules/_shared/InplaceVolumes/sensitivityUtils";
import { IndexValueCriteria } from "@modules/_shared/InplaceVolumes/TableDefinitionsAccessor";
import { createHoverTextForVolume } from "@modules/_shared/InplaceVolumes/volumeStringUtils";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../interfaces";
import { FLUID_INDEX_COLUMN } from "../view/utils/computeVolumeChangeDecomposition";

import { selectedIndexValueCriteriaAtom, showTableAtom } from "./atoms/baseAtoms";
import {
    areSelectedTablesComparableAtom,
    areSourcesDistinctAtom,
    availableComparisonTableNamesAtom,
    availableIndicesWithValuesAtom,
    availableReferenceTableNamesAtom,
    availableResultNamesAtom,
    commonIndicesWithValuesAtom,
    comparisonSensitivitiesAtom,
    indexColumnDifferencesAtom,
    indexColumnsWithNoSelectedValuesAtom,
    isCrossTableComparisonAtom,
    isIndexValueIntersectionActiveAtom,
    isSingleEnsembleComparisonAtom,
    referenceSensitivitiesAtom,
    waterfallFactorSpecAtom,
} from "./atoms/derivedAtoms";
import {
    selectedComparisonEnsembleIdentAtom,
    selectedComparisonSensitivityCaseAtom,
    selectedComparisonTableNameAtom,
    selectedIndicesWithValuesAtom,
    selectedReferenceEnsembleIdentAtom,
    selectedReferenceSensitivityCaseAtom,
    selectedReferenceTableNameAtom,
    selectedResultNameAtom,
    selectedSubplotByAtom,
} from "./atoms/persistableFixableAtoms";
import { tableDefinitionsQueryAtom } from "./atoms/queryAtoms";

const NO_SUBPLOT_VALUE = "__none__";

/** Number of index values listed in the mismatch banner before the rest are left out. */
const MAX_LISTED_INDEX_VALUES = 6;

function formatIndexValueList(values: string[]): string {
    const listed = values.slice(0, MAX_LISTED_INDEX_VALUES).join(", ");
    return values.length > MAX_LISTED_INDEX_VALUES ? `${listed}, ... (${values.length} in total)` : listed;
}

function makeSensitivityCaseItems(sensitivities: EnsembleSensitivities | null): ComboboxItem<string>[] {
    if (!sensitivities) {
        return [];
    }
    return getSensitivityCaseOptions(sensitivities).map((option) => ({
        label: option.label,
        value: makeSensitivityCaseKey(option.caseIdent),
    }));
}

function findSensitivityCaseByKey(
    sensitivities: EnsembleSensitivities | null,
    key: string | null,
): SensitivityCaseIdent | null {
    if (!sensitivities || key === null) {
        return null;
    }
    return (
        getSensitivityCaseOptions(sensitivities).find((option) => makeSensitivityCaseKey(option.caseIdent) === key)
            ?.caseIdent ?? null
    );
}

export function Settings(props: ModuleSettingsProps<Interfaces>): React.ReactNode {
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const statusWriter = useStatusWriter(props.settingsContext);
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
    const ensembleRealizationFilterFunction = useEnsembleRealizationFilterFunc(props.workbenchSession);

    const tableDefinitionsQuery = useAtomValue(tableDefinitionsQueryAtom);

    const [referenceEnsembleIdent, setReferenceEnsembleIdent] = useAtom(selectedReferenceEnsembleIdentAtom);
    const [comparisonEnsembleIdent, setComparisonEnsembleIdent] = useAtom(selectedComparisonEnsembleIdentAtom);
    const [selectedReferenceTableName, setSelectedReferenceTableName] = useAtom(selectedReferenceTableNameAtom);
    const [selectedComparisonTableName, setSelectedComparisonTableName] = useAtom(selectedComparisonTableNameAtom);
    const [selectedReferenceSensitivityCase, setSelectedReferenceSensitivityCase] = useAtom(
        selectedReferenceSensitivityCaseAtom,
    );
    const [selectedComparisonSensitivityCase, setSelectedComparisonSensitivityCase] = useAtom(
        selectedComparisonSensitivityCaseAtom,
    );
    const referenceSensitivities = useAtomValue(referenceSensitivitiesAtom);
    const comparisonSensitivities = useAtomValue(comparisonSensitivitiesAtom);
    const [selectedResultName, setSelectedResultName] = useAtom(selectedResultNameAtom);
    const [selectedSubplotBy, setSelectedSubplotBy] = useAtom(selectedSubplotByAtom);
    const [selectedIndicesWithValues, setSelectedIndicesWithValues] = useAtom(selectedIndicesWithValuesAtom);
    const [showTable, setShowTable] = useAtom(showTableAtom);
    const [selectedIndexValueCriteria, setSelectedIndexValueCriteria] = useAtom(selectedIndexValueCriteriaAtom);

    const availableReferenceTableNames = useAtomValue(availableReferenceTableNamesAtom);
    const availableComparisonTableNames = useAtomValue(availableComparisonTableNamesAtom);
    const availableResultNames = useAtomValue(availableResultNamesAtom);
    const availableIndicesWithValues = useAtomValue(availableIndicesWithValuesAtom);
    const commonIndicesWithValues = useAtomValue(commonIndicesWithValuesAtom);
    const indexColumnDifferences = useAtomValue(indexColumnDifferencesAtom);
    const indexColumnsWithNoSelectedValues = useAtomValue(indexColumnsWithNoSelectedValuesAtom);
    const areSourcesDistinct = useAtomValue(areSourcesDistinctAtom);
    const areSelectedTablesComparable = useAtomValue(areSelectedTablesComparableAtom);
    const waterfallFactorSpec = useAtomValue(waterfallFactorSpecAtom);
    const isSingleEnsembleComparison = useAtomValue(isSingleEnsembleComparisonAtom);
    const isCrossTableComparison = useAtomValue(isCrossTableComparisonAtom);
    const isIndexValueIntersectionActive = useAtomValue(isIndexValueIntersectionActiveAtom);

    reportQueryErrors(statusWriter, tableDefinitionsQuery.queryResults);
    useLogQueries(props.settingsContext, tableDefinitionsQuery.queryResults);

    // Cases belong to the ensemble: pick a default for a new one instead of keeping an empty or stale case.
    function handleReferenceEnsembleChange(ensembleIdent: RegularEnsembleIdent | null) {
        setReferenceEnsembleIdent(ensembleIdent);
        setSelectedReferenceSensitivityCase(FIXUP);
    }

    function handleComparisonEnsembleChange(ensembleIdent: RegularEnsembleIdent | null) {
        setComparisonEnsembleIdent(ensembleIdent);
        setSelectedComparisonSensitivityCase(FIXUP);
    }

    const persistedReferenceEnsembleAnnotations = useMakePersistableFixableAtomAnnotations(
        selectedReferenceEnsembleIdentAtom,
    );
    const persistedComparisonEnsembleAnnotations = useMakePersistableFixableAtomAnnotations(
        selectedComparisonEnsembleIdentAtom,
    );
    const referenceTableNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedReferenceTableNameAtom);
    const comparisonTableNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedComparisonTableNameAtom);
    const referenceSensitivityCaseAnnotations = useMakePersistableFixableAtomAnnotations(
        selectedReferenceSensitivityCaseAtom,
    );
    const persistedComparisonSensitivityCaseAnnotations = useMakePersistableFixableAtomAnnotations(
        selectedComparisonSensitivityCaseAtom,
    );
    const resultNameAnnotations = useMakePersistableFixableAtomAnnotations(selectedResultNameAtom);
    const subplotByAnnotations = useMakePersistableFixableAtomAnnotations(selectedSubplotByAtom);

    // areSourcesDistinct is also false while either table is still unselected/loading, so only treat
    // this as a real duplicate-source error once both full sources (ensemble + table) are known.
    const isSameSourceSelectedTwice = Boolean(
        referenceEnsembleIdent.value &&
        comparisonEnsembleIdent.value &&
        selectedReferenceTableName.value &&
        selectedComparisonTableName.value &&
        !areSourcesDistinct,
    );

    const duplicateSourceAnnotation: SettingAnnotation = {
        type: "error",
        message: "Must differ from the reference",
    };
    const comparisonEnsembleAnnotations: SettingAnnotation[] =
        isSameSourceSelectedTwice && !comparisonSensitivities
            ? [...persistedComparisonEnsembleAnnotations, duplicateSourceAnnotation]
            : persistedComparisonEnsembleAnnotations;
    const comparisonSensitivityCaseAnnotations: SettingAnnotation[] =
        isSameSourceSelectedTwice && comparisonSensitivities
            ? [...persistedComparisonSensitivityCaseAnnotations, duplicateSourceAnnotation]
            : persistedComparisonSensitivityCaseAnnotations;

    if (areSourcesDistinct && !areSelectedTablesComparable) {
        statusWriter.addWarning("The selected table sources share no index columns and are not comparable.");
    }

    const isIndexValueIntersectionEnabled = selectedIndexValueCriteria === IndexValueCriteria.ALLOW_INTERSECTION;

    const referenceTableNameOptions: ComboboxItem<string>[] = availableReferenceTableNames.map((name) => ({
        label: name,
        value: name,
    }));
    const comparisonTableNameOptions: ComboboxItem<string>[] = availableComparisonTableNames.map((name) => ({
        label: name,
        value: name,
    }));

    const resultNameOptions: ComboboxItem<string>[] = availableResultNames.map((name) => ({
        label: name,
        value: name,
        hoverText: createHoverTextForVolume(name),
    }));

    const subplotByOptions: ComboboxItem<string>[] = [
        { label: "None (single waterfall)", value: NO_SUBPLOT_VALUE },
        ...commonIndicesWithValues.map((index) => ({ label: index.indexColumn, value: index.indexColumn })),
    ];

    function handleIndexValuesChange(indexColumn: string, values: string[]) {
        const withoutFluid = selectedIndicesWithValues.value.filter(
            (index) => index.indexColumn !== FLUID_INDEX_COLUMN,
        );
        const hasExistingEntry = withoutFluid.some((index) => index.indexColumn === indexColumn);
        // A persisted/template selection that omits a newly available column has no entry to update, so
        // it must be appended rather than left stuck without a value.
        const newIndicesWithValues = hasExistingEntry
            ? withoutFluid.map((index) => (index.indexColumn === indexColumn ? { indexColumn, values } : index))
            : [...withoutFluid, { indexColumn, values }];
        setSelectedIndicesWithValues(newIndicesWithValues);
    }

    const isResultNotDecomposable = selectedResultName.value !== null && waterfallFactorSpec === null;

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
                <Setting.Section title="Sources" defaultOpen>
                    <Setting.Field
                        label="Reference ensemble"
                        help={{
                            title: "Reference and comparison",
                            content: (
                                <>
                                    The change is computed as <b>comparison &minus; reference</b>.
                                    <br />
                                    <br />
                                    The comparison works on per-ensemble means, so the two sides do not need to share
                                    realization numbering.
                                    <br />
                                    <br />
                                    Each side has its own table source, so the same ensemble can be used on both sides
                                    to compare two table sources against each other.
                                    <br />
                                    <br />
                                    For an ensemble with sensitivities, each side also selects a sensitivity case and
                                    only that case&apos;s realizations are used, e.g. to compare a case against the base
                                    case (rms_seed) of the same ensemble.
                                </>
                            ),
                        }}
                        annotations={persistedReferenceEnsembleAnnotations}
                    >
                        <EnsembleDropdown
                            aria-label="Reference ensemble"
                            ensembles={ensembleSet.getRegularEnsembleArray()}
                            value={referenceEnsembleIdent.value}
                            ensembleRealizationFilterFunction={ensembleRealizationFilterFunction}
                            onValueChange={handleReferenceEnsembleChange}
                        />
                    </Setting.Field>
                    <Setting.Field
                        label="Reference table"
                        annotations={referenceTableNameAnnotations}
                        loadingOverlay={tableDefinitionsQuery.isLoading}
                        errorOverlay={
                            !tableDefinitionsQuery.isLoading &&
                            referenceEnsembleIdent.value &&
                            referenceTableNameOptions.length === 0
                                ? "No inplace volumes tables in this ensemble."
                                : undefined
                        }
                    >
                        <Combobox
                            aria-label="Reference table"
                            value={selectedReferenceTableName.value}
                            items={referenceTableNameOptions}
                            onValueChange={(v) => setSelectedReferenceTableName(v)}
                        />
                    </Setting.Field>
                    {referenceSensitivities && (
                        <Setting.Field
                            label="Reference sensitivity case"
                            annotations={referenceSensitivityCaseAnnotations}
                        >
                            <Combobox
                                aria-label="Reference sensitivity case"
                                placeholder="Sensitivity case"
                                value={
                                    selectedReferenceSensitivityCase.value
                                        ? makeSensitivityCaseKey(selectedReferenceSensitivityCase.value)
                                        : null
                                }
                                items={makeSensitivityCaseItems(referenceSensitivities)}
                                onValueChange={(value) =>
                                    setSelectedReferenceSensitivityCase(
                                        findSensitivityCaseByKey(referenceSensitivities, value),
                                    )
                                }
                            />
                        </Setting.Field>
                    )}

                    <Setting.Field label="Comparison ensemble" annotations={comparisonEnsembleAnnotations}>
                        <EnsembleDropdown
                            aria-label="Comparison ensemble"
                            ensembles={ensembleSet.getRegularEnsembleArray()}
                            value={comparisonEnsembleIdent.value}
                            ensembleRealizationFilterFunction={ensembleRealizationFilterFunction}
                            onValueChange={handleComparisonEnsembleChange}
                        />
                    </Setting.Field>
                    <Setting.Field
                        label="Comparison table"
                        annotations={comparisonTableNameAnnotations}
                        loadingOverlay={tableDefinitionsQuery.isLoading}
                        errorOverlay={
                            !tableDefinitionsQuery.isLoading &&
                            comparisonEnsembleIdent.value &&
                            comparisonTableNameOptions.length === 0
                                ? "No inplace volumes tables in this ensemble."
                                : undefined
                        }
                    >
                        <Combobox
                            aria-label="Comparison table"
                            value={selectedComparisonTableName.value}
                            items={comparisonTableNameOptions}
                            onValueChange={(v) => setSelectedComparisonTableName(v)}
                        />
                    </Setting.Field>
                    {comparisonSensitivities && (
                        <Setting.Field
                            label="Comparison sensitivity case"
                            annotations={comparisonSensitivityCaseAnnotations}
                        >
                            <Combobox
                                aria-label="Comparison sensitivity case"
                                placeholder="Sensitivity case"
                                value={
                                    selectedComparisonSensitivityCase.value
                                        ? makeSensitivityCaseKey(selectedComparisonSensitivityCase.value)
                                        : null
                                }
                                items={makeSensitivityCaseItems(comparisonSensitivities)}
                                onValueChange={(value) =>
                                    setSelectedComparisonSensitivityCase(
                                        findSensitivityCaseByKey(comparisonSensitivities, value),
                                    )
                                }
                            />
                        </Setting.Field>
                    )}

                    {isCrossTableComparison && (
                        <Setting.Banner type="warning" title="Comparing different table sources" report>
                            Differences in BULK and PORO between table sources reflect gridding and upscaling as well as
                            any reservoir change, so the factor contributions are not a like-for-like comparison.
                            {isSingleEnsembleComparison && " Both sides use the same ensemble."}
                        </Setting.Banner>
                    )}
                </Setting.Section>
                <Setting.Section title="Data" defaultOpen>
                    <Setting.Field
                        label="Response"
                        annotations={resultNameAnnotations}
                        errorOverlay={
                            !tableDefinitionsQuery.isLoading && areSourcesDistinct && resultNameOptions.length === 0
                                ? "Neither STOIIP nor GIIP is available for the selected tables."
                                : undefined
                        }
                    >
                        <Combobox
                            value={selectedResultName.value}
                            items={resultNameOptions}
                            onValueChange={(v) => setSelectedResultName(v)}
                        />
                    </Setting.Field>

                    <Setting.Field label="Subplot by" annotations={subplotByAnnotations}>
                        <Combobox
                            value={selectedSubplotBy.value ?? NO_SUBPLOT_VALUE}
                            items={subplotByOptions}
                            onValueChange={(v) => setSelectedSubplotBy(v === NO_SUBPLOT_VALUE ? null : v)}
                        />
                    </Setting.Field>

                    {isResultNotDecomposable && (
                        <Setting.Banner
                            type="warning"
                            title={`${selectedResultName.value} cannot be decomposed for the selected table`}
                            report
                        >
                            The volume columns it is built from (BULK, PORV, HCPV) must all be available.
                        </Setting.Banner>
                    )}

                    <Setting.Field stacked>
                        <SwitchCompositions.WithLabel
                            label="Show contributions table below plot"
                            checked={showTable}
                            onCheckedChange={setShowTable}
                            size="small"
                        />
                    </Setting.Field>
                </Setting.Section>

                <Setting.Section title="Filters" defaultOpen>
                    {indexColumnDifferences.length > 0 && (
                        <Setting.Banner type="warning" title="The two sources do not have the same indices" report>
                            <ul className="ml-md list-disc">
                                {indexColumnDifferences.map((difference) => (
                                    <li key={difference.indexColumn}>
                                        <strong>{difference.indexColumn}</strong>
                                        {difference.missingFrom !== null ? (
                                            <>
                                                {" "}
                                                exists only in the{" "}
                                                {difference.missingFrom === "comparison" ? "reference" : "comparison"},
                                                so it cannot be used.
                                            </>
                                        ) : (
                                            <>
                                                {difference.referenceOnlyValues.length > 0 && (
                                                    <>
                                                        {" "}
                                                        only in reference:{" "}
                                                        {formatIndexValueList(difference.referenceOnlyValues)}.
                                                    </>
                                                )}
                                                {difference.comparisonOnlyValues.length > 0 && (
                                                    <>
                                                        {" "}
                                                        only in comparison:{" "}
                                                        {formatIndexValueList(difference.comparisonOnlyValues)}.
                                                    </>
                                                )}
                                            </>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-xs">
                                {isIndexValueIntersectionActive
                                    ? "Only values present in both are compared, so the totals below are for that shared subset and will not match the full-field volumes."
                                    : "These indices are left unfiltered, so the full volume of both sources is compared and the difference in coverage shows up in the BULK contribution."}
                            </div>
                        </Setting.Banner>
                    )}

                    {commonIndicesWithValues.length > 0 && (
                        <Setting.Field
                            help={{
                                title: "Compare shared index values only",
                                content: (
                                    <>
                                        When the two sources offer different zones, regions or facies, this controls how
                                        the mismatch is resolved.
                                        <br />
                                        <br />
                                        <b>Off</b>: the mismatching index is left unfiltered. Both sources are compared
                                        in full, so the anchor bars are the whole-field volumes and any difference in
                                        coverage lands in the BULK contribution.
                                        <br />
                                        <br />
                                        <b>On</b>: only values present in both are included, giving a like-for-like
                                        comparison of the shared sub-domain. The anchor bars are then partial volumes
                                        and will not match the reported field volumes.
                                    </>
                                ),
                            }}
                        >
                            <SwitchCompositions.WithLabel
                                checked={isIndexValueIntersectionEnabled}
                                onCheckedChange={(checked) =>
                                    setSelectedIndexValueCriteria(
                                        checked
                                            ? IndexValueCriteria.ALLOW_INTERSECTION
                                            : IndexValueCriteria.REQUIRE_EQUALITY,
                                    )
                                }
                                size="small"
                            >
                                Compare shared index values only
                            </SwitchCompositions.WithLabel>
                        </Setting.Field>
                    )}

                    {availableIndicesWithValues.map((indexWithValues) => (
                        <Setting.Field
                            key={indexWithValues.indexColumn}
                            label={indexWithValues.indexColumn}
                            stacked
                            errorOverlay={
                                indexWithValues.values.length === 0
                                    ? "The two sources have no values in common for this index."
                                    : undefined
                            }
                            annotations={
                                indexColumnsWithNoSelectedValues.includes(indexWithValues.indexColumn)
                                    ? [{ type: "error", message: "Select at least one value" }]
                                    : undefined
                            }
                        >
                            <Select
                                options={indexWithValues.values.map((value) => ({
                                    value,
                                    label: value.toString(),
                                }))}
                                // A column without an entry has never been filtered - all its values count as selected
                                value={
                                    selectedIndicesWithValues.value.find(
                                        (index) => index.indexColumn === indexWithValues.indexColumn,
                                    )?.values ?? indexWithValues.values
                                }
                                multiple
                                size={Math.max(Math.min(indexWithValues.values.length, 10), 3)}
                                showQuickSelectButtons
                                onValueChange={(values) => handleIndexValuesChange(indexWithValues.indexColumn, values)}
                            />
                        </Setting.Field>
                    ))}
                </Setting.Section>
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
