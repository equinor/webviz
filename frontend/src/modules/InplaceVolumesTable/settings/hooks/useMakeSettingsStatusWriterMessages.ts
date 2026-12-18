import React from "react";

import { useAtomValue } from "jotai";

import type { SettingsContext } from "@framework/ModuleContext";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { useStatusWriter } from "@framework/StatusWriter";
import { useLogQueries } from "@framework/utils/queryLogging";
import type { FieldAnnotations, SettingBannerMessage } from "@lib/components/Setting";
import { reportQueryErrors } from "@modules/_shared/utils/reportErrors";

import type { Interfaces } from "../../interfaces";
import { tableDefinitionsQueryAtom } from "../atoms/queryAtoms";

/**
 * Single place for all status writes for the InplaceVolumesNew settings:
 * - Reports and logs table definition query errors.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every
 *   field's error annotations are reported as ActionRequired without each field wiring it manually.
 * - Exposes `handlePanelBannerMessagesChange` for `Setting.Panel`'s `onBannerMessagesChange`. Warning banners are
 *   reported as warnings, e.g. a selected ensemble without tables: the ensemble setting itself is not invalid,
 *   but the banner clarifies why the dependent settings have no valid value.
 */
export function useMakeSettingsStatusWriterMessages(settingsContext: SettingsContext<Interfaces>): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
    handlePanelBannerMessagesChange: (messages: SettingBannerMessage[]) => void;
} {
    const statusWriter = useStatusWriter(settingsContext);
    const annotationsStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });
    const bannersStatusWriter = useStatusWriter(settingsContext, { resetOnRender: false });
    const tableDefinitionsQueryResult = useAtomValue(tableDefinitionsQueryAtom);

    reportQueryErrors(statusWriter, tableDefinitionsQueryResult.queryResults);
    useLogQueries(settingsContext, tableDefinitionsQueryResult.queryResults);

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

    const handlePanelBannerMessagesChange = React.useCallback(
        function handlePanelBannerMessagesChange(messages: SettingBannerMessage[]) {
            bannersStatusWriter.set(
                messages
                    .filter((banner) => banner.type === "warning")
                    .map((banner) => ({ category: StatusCategory.WARNING, message: banner.message })),
            );
        },
        [bannersStatusWriter],
    );

    return { handlePanelAnnotationsChange, handlePanelBannerMessagesChange };
}
