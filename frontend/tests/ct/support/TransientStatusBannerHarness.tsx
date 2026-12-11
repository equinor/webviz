import React from "react";

import { useTransientStatusBanner } from "@framework/internal/components/Content/private-components/ViewWrapper/private-components/useTransientStatusBanner";
import type { StatusEntry } from "@framework/internal/PrivateModuleInstanceStatusManager";
import { StatusCategory } from "@framework/ModuleInstanceStatusManager";

type Props = { visible: boolean; messages: string[] };

export function TransientStatusBannerHarness(props: Props): React.ReactNode {
    const activeEntries = React.useMemo<StatusEntry[]>(
        () =>
            props.messages.map((message) => ({
                id: message,
                identity: message,
                groupKey: ["test"],
                category: StatusCategory.WARNING,
                message,
                additionalInfo: null,
                canRetry: false,
                stack: null,
            })),
        [props.messages],
    );
    const banner = useTransientStatusBanner({
        activeEntries,
        isLoading: false,
        isVisible: props.visible,
        minTimeoutMs: 15000,
        makeText: (entries) => entries.map((entry) => entry.message).join(", "),
    });

    return (
        <div style={{ display: props.visible ? undefined : "none" }}>
            {banner.entries.length > 0 && (
                <div ref={banner.bannerRef} data-testid="banner">
                    {banner.entries.map((entry) => entry.message).join(", ")}
                    <div ref={banner.countdownRef} data-testid="countdown" />
                </div>
            )}
        </div>
    );
}
