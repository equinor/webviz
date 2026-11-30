import React from "react";

import { SettingPanelAnnotationsContext, SettingSectionStatusContext } from "@lib/components/Setting";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import type { DashboardSettingDefinition } from "../DashboardSettingDefinition";

import { DashboardSettingIndicator } from "./DashboardSettingIndicator";

export type DashboardControlledSettingProps<TValue> = {
    // The label of the setting
    label: string;
    // The dashboard value
    value: TValue;
    // Whether the dashboard value is valid in the context of the setting it controls
    isValueValidHere: boolean;
    // Whether the setting is currently controlled by the dashboard setting
    isControlled: boolean;
    // Whether the setting is disabled (e.g. not applicable in the current mode) - the dashboard value is still shown,
    // muted, but an invalid value is not reported
    isDisabled?: boolean;
    // The dashboard setting controlling the value - provides the default representation of it
    controlledBy: DashboardSettingDefinition<TValue, any>;
    // Opt-out of the dashboard setting's value representation
    valueRepresentation?: (value: TValue) => React.ReactNode;
    // Render prop receiving the label (with the dashboard setting indicator while controlled) and a function wrapping
    // the setting's regular editor - which is replaced by the dashboard value while the setting is controlled
    children: (label: React.ReactNode, wrapSetting: (editor: React.ReactNode) => React.ReactNode) => React.ReactNode;
};

/**
 * Handles a setting that can be controlled by a dashboard setting: provides the label with the dashboard setting
 * indicator, and wraps the regular editor so the dashboard value is shown as text (or a message when it is not
 * valid here) while controlled.
 */
export function DashboardControlledSetting<TValue>(props: DashboardControlledSettingProps<TValue>): React.ReactNode {
    const fieldId = React.useId();
    const isInvalidDashboardValue = props.isControlled && !props.isValueValidHere;
    const shouldReportInvalidDashboardValue = isInvalidDashboardValue && !props.isDisabled;
    const reportAnnotations = React.useContext(SettingPanelAnnotationsContext);
    const sectionStatus = React.useContext(SettingSectionStatusContext);

    // Report invalid dashboard setting to setting panel annotations
    React.useEffect(
        function reportSettingAnnotation() {
            if (!reportAnnotations || !shouldReportInvalidDashboardValue) {
                return;
            }

            reportAnnotations(fieldId, [
                { type: "error", message: `Dashboard setting value for "${props.label}" is not valid here` },
            ]);

            return function retractSettingAnnotation() {
                reportAnnotations(fieldId, []);
            };
        },
        [reportAnnotations, fieldId, shouldReportInvalidDashboardValue, props.label],
    );

    // Reports invalid dashboard setting to setting section status
    React.useEffect(
        function reportFieldStatus() {
            if (!sectionStatus || !shouldReportInvalidDashboardValue) {
                return;
            }

            sectionStatus.reportField(fieldId, {
                hasInvalidValue: true,
                hasError: false,
                hasWarning: false,
                hasInfo: false,
            });

            return function retractFieldStatus() {
                sectionStatus.unregisterField(fieldId);
            };
        },
        [sectionStatus, fieldId, shouldReportInvalidDashboardValue],
    );

    const label = props.isControlled ? (
        <span className="gap-x-2xs flex items-center">
            {props.label}
            <DashboardSettingIndicator
                dashboardSettingLabel={props.controlledBy.label}
                isValueValidHere={props.isValueValidHere}
            />
        </span>
    ) : (
        props.label
    );

    function wrapSetting(editor: React.ReactNode): React.ReactNode {
        if (!props.isControlled) {
            return editor;
        }

        if (!props.isValueValidHere) {
            return (
                <i className={resolveClassNames("text-warning-subtle text-body-sm", { "opacity-50": props.isDisabled })}>
                    Dashboard value not valid here
                </i>
            );
        }

        return (
            <span className={resolveClassNames("text-body-sm", { "opacity-50": props.isDisabled })}>
                {props.valueRepresentation
                    ? props.valueRepresentation(props.value)
                    : props.controlledBy.valueRepresentation(props.value)}
            </span>
        );
    }

    return props.children(label, wrapSetting);
}
