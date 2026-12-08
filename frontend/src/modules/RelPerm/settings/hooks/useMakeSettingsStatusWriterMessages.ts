import React from "react";

import { useAtomValue } from "jotai";

import type { SettingsStatusWriter } from "@framework/StatusWriter";
import type { FieldAnnotations } from "@lib/components/Setting";
import { useFlagActionRequiredToStatusWriter } from "@modules/_shared/hooks/useAddStatusWriterMessages";
import { propagateQueryErrorsToStatusWriter } from "@modules/_shared/utils/propagateApiErrorToStatusWriter";

import { relPermTableDefinitionQueriesAtom, relPermTableNamesQueriesAtom } from "../atoms/queryAtoms";

/**
 * Single place for all `statusWriter` writes for the RelPerm settings:
 * - Propagates table name and table definition query errors.
 * - Exposes `handlePanelAnnotationsChange` for `Setting.Panel`'s `onAnnotationsChange`, so every
 *   field's error annotations are reported as ActionRequired.
 */
export function useMakeSettingsStatusWriterMessages(statusWriter: SettingsStatusWriter): {
    handlePanelAnnotationsChange: (annotations: FieldAnnotations) => void;
} {
    const tableNameQueries = useAtomValue(relPermTableNamesQueriesAtom);
    const tableDefinitionQueries = useAtomValue(relPermTableDefinitionQueriesAtom);
    const addActionRequiredToStatusWriter = useFlagActionRequiredToStatusWriter(statusWriter);

    propagateQueryErrorsToStatusWriter(tableNameQueries, statusWriter);
    propagateQueryErrorsToStatusWriter(tableDefinitionQueries, statusWriter);

    const handlePanelAnnotationsChange = React.useCallback(
        function handlePanelAnnotationsChange(annotations: FieldAnnotations) {
            const invalidFieldValueMessages = Object.values(annotations)
                .flat()
                .filter((annotation) => annotation.type === "error")
                .map((annotation) => annotation.message);
            addActionRequiredToStatusWriter(invalidFieldValueMessages);
        },
        [addActionRequiredToStatusWriter],
    );

    return { handlePanelAnnotationsChange };
}
