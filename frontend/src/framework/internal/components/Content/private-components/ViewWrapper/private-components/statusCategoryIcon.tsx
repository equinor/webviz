import type React from "react";

import { Block, Error, SyncDisabled, Warning } from "@mui/icons-material";

import { StatusCategory } from "@framework/ModuleInstanceStatus";

export type StatusCategoryIconProps = {
    category: StatusCategory;
};

export function StatusCategoryIcon(props: StatusCategoryIconProps): React.ReactNode {
    return <span className="text-body-lg flex shrink-0">{makeIcon(props.category)}</span>;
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
    }
}
