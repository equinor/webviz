import React from "react";

import { useAtom } from "jotai";

import type { ModuleSettingsProps } from "@framework/Module";
import { StatusCategory } from "@framework/ModuleInstanceStatus";
import { useStatusWriter } from "@framework/StatusWriter";
import { Combobox } from "@lib/components/Combobox";
import { NumberInput } from "@lib/components/NumberInput";
import type { FieldAnnotations } from "@lib/components/Setting";
import { Setting } from "@lib/components/Setting";
import { SwitchCompositions } from "@lib/components/Switch/compositions";

import type { Interfaces } from "../interfaces";
import type { StatusScenario } from "../typesAndEnums";

import { statusScenarioAtom } from "./atoms/baseAtoms";

const VALUE_MIN = 0;
const VALUE_MAX = 10;
const UNAVAILABLE_OPTION = "unavailable";
const OPTIONS = [
    { value: "a", label: "Option A" },
    { value: "b", label: "Option B" },
    { value: UNAVAILABLE_OPTION, label: "Unavailable option (invalid)" },
];

export function Settings(props: ModuleSettingsProps<Interfaces>): React.ReactNode {
    const [scenario, setScenario] = useAtom(statusScenarioAtom);
    const [value, setValue] = React.useState<number | null>(5);
    const [option, setOption] = React.useState<string>("a");

    const annotationsStatusWriter = useStatusWriter(props.settingsContext, {
        groupKey: ["annotations"],
        resetOnRender: false,
    });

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

    function updateScenario(changes: Partial<StatusScenario>) {
        setScenario(function applyChanges(previous) {
            return { ...previous, ...changes };
        });
    }

    function makeCountChangeHandler(key: keyof StatusScenario, max: number) {
        return function handleCountChange(newValue: number | null) {
            updateScenario({ [key]: Math.min(max, Math.max(0, newValue ?? 0)) });
        };
    }

    function makeSwitchChangeHandler(key: keyof StatusScenario) {
        return function handleSwitchChange(checked: boolean) {
            updateScenario({ [key]: checked });
        };
    }

    function handleOptionChange(newOption: string | null) {
        if (newOption) {
            setOption(newOption);
        }
    }

    const isValueInvalid = value === null || value < VALUE_MIN || value > VALUE_MAX;
    const valueErrorAnnotation = isValueInvalid ? `Value must be between ${VALUE_MIN} and ${VALUE_MAX}` : undefined;
    const optionErrorAnnotation = option === UNAVAILABLE_OPTION ? "The selected option is not available" : undefined;

    return (
        <Setting.ScrollArea>
            <Setting.Panel onAnnotationsChange={handlePanelAnnotationsChange}>
                <Setting.Section title="Reported by the view" defaultOpen>
                    <Setting.Field label="Loading">
                        <SwitchCompositions.WithLabel
                            checked={scenario.isLoading}
                            onCheckedChange={makeSwitchChangeHandler("isLoading")}
                            label="Keep the module loading"
                        />
                    </Setting.Field>
                    <Setting.Field label="Warnings">
                        <NumberInput
                            value={scenario.numWarnings}
                            onValueChange={makeCountChangeHandler("numWarnings", 10)}
                            min={0}
                            max={10}
                        />
                    </Setting.Field>
                    <Setting.Field label="Stacked warnings">
                        <NumberInput
                            value={scenario.numStackedWarnings}
                            onValueChange={makeCountChangeHandler("numStackedWarnings", 20)}
                            min={0}
                            max={20}
                        />
                    </Setting.Field>
                    <Setting.Field label="Data errors">
                        <NumberInput
                            value={scenario.numDataErrors}
                            onValueChange={makeCountChangeHandler("numDataErrors", 5)}
                            min={0}
                            max={5}
                        />
                    </Setting.Field>
                    <Setting.Field label="Retryable errors">
                        <NumberInput
                            value={scenario.numRetryableErrors}
                            onValueChange={makeCountChangeHandler("numRetryableErrors", 5)}
                            min={0}
                            max={5}
                        />
                    </Setting.Field>
                    <Setting.Field label="Retry">
                        <div className="gap-y-3xs flex flex-col">
                            <SwitchCompositions.WithLabel
                                checked={scenario.retryableErrorsHaveRetry}
                                onCheckedChange={makeSwitchChangeHandler("retryableErrorsHaveRetry")}
                                label="With retry action"
                            />
                            <SwitchCompositions.WithLabel
                                checked={scenario.retryFailsAgain}
                                onCheckedChange={makeSwitchChangeHandler("retryFailsAgain")}
                                label="Retry fails again"
                            />
                        </div>
                    </Setting.Field>
                    <Setting.Field label="Messages">
                        <SwitchCompositions.WithLabel
                            checked={scenario.useLongMessages}
                            onCheckedChange={makeSwitchChangeHandler("useLongMessages")}
                            label="Use long messages"
                        />
                    </Setting.Field>
                </Setting.Section>
                <Setting.Section title="Invalid settings" defaultOpen>
                    <Setting.Field label={`Value (${VALUE_MIN}–${VALUE_MAX})`} errorAnnotation={valueErrorAnnotation}>
                        <NumberInput value={value} onValueChange={setValue} />
                    </Setting.Field>
                    <Setting.Field label="Option" errorAnnotation={optionErrorAnnotation} stacked>
                        <Combobox items={OPTIONS} value={option} onValueChange={handleOptionChange} />
                    </Setting.Field>
                </Setting.Section>
            </Setting.Panel>
        </Setting.ScrollArea>
    );
}
