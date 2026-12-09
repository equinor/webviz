import React from "react";

import { SettingPanelAnnotationsContext, SettingSectionStatusContext } from "@lib/components/Setting";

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
    const reportAnnotations = React.useContext(SettingPanelAnnotationsContext);
    const sectionStatus = React.useContext(SettingSectionStatusContext);

    // Report invalid dashboard setting to setting panel annotations
    React.useEffect(
        function reportSettingAnnotation() {
            if (!reportAnnotations || !isInvalidDashboardValue) {
                return;
            }

            reportAnnotations(fieldId, [
                {
                    type: "info",
                    message: `Dashboard setting value for "${props.label}" is not valid here`,
                    source: "dashboardSetting",
                },
            ]);

            return function retractSettingAnnotation() {
                reportAnnotations(fieldId, []);
            };
        },
        [reportAnnotations, fieldId, isInvalidDashboardValue, props.label],
    );

    // Reports invalid dashboard setting to setting section status
    React.useEffect(
        function reportFieldStatus() {
            if (!sectionStatus || !isInvalidDashboardValue) {
                return;
            }

            sectionStatus.reportField(fieldId, {
                hasInvalidValue: false,
                hasError: false,
                hasWarning: false,
                hasInfo: true,
            });

            return function retractFieldStatus() {
                sectionStatus.unregisterField(fieldId);
            };
        },
        [sectionStatus, fieldId, isInvalidDashboardValue],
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
            return <i className="text-info-subtle text-body-sm">Dashboard value not valid here</i>;
        }

        return (
            <span className="text-body-sm">
                {props.valueRepresentation
                    ? props.valueRepresentation(props.value)
                    : props.controlledBy.valueRepresentation(props.value)}
            </span>
        );
    }

    return props.children(label, wrapSetting);
}
