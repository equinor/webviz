import type React from "react";

import { Block, Error, SyncDisabled, Warning } from "@mui/icons-material";

import { StatusCategory } from "@framework/ModuleInstanceStatusManager";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

export type StatusCategoryIconProps = {
    category: StatusCategory;
    /** "md" matches the icons of small icon buttons. @default "lg" */
    size?: "md" | "lg";
};

export function StatusCategoryIcon(props: StatusCategoryIconProps): React.ReactNode {
    const size = props.size ?? "lg";

    return (
        <span
            className={resolveClassNames("flex shrink-0", {
                "text-body-md": size === "md",
                "text-body-lg": size === "lg",
            })}
        >
            {makeIcon(props.category)}
        </span>
    );
}

function makeIcon(category: StatusCategory): React.ReactNode {
    switch (category) {
        case StatusCategory.ACTION_REQUIRED:
            return <Block fontSize="inherit" color="error" />;
        case StatusCategory.DATA_ERROR:
            return <Error fontSize="inherit" color="error" />;
        case StatusCategory.RETRYABLE_ERROR:
            return <SyncDisabled fontSize="inherit" color="error" />;
        case StatusCategory.WARNING:
            return <Warning fontSize="inherit" color="warning" />;
        case StatusCategory.DASHBOARD_SETTING_UNAVAILABLE:
            return <Block fontSize="inherit" color="info" />;
    }
}
