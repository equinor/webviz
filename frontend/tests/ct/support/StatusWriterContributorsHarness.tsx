import React from "react";

import {
    ModuleInstanceStatusManagerTopic,
    PrivateModuleInstanceStatusManager,
} from "@framework/internal/PrivateModuleInstanceStatusManager";
import type { ModuleSideContext } from "@framework/ModuleContext";
import { useStatusWriter } from "@framework/StatusWriter";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";

type StatusContext = Pick<ModuleSideContext<any>, "getStatusManager" | "getLogger">;

type Props = { showSecond: boolean };

// Two components with their own status writer in the same view, like two DPF wrappers
export function StatusWriterContributorsHarness(props: Props): React.ReactNode {
    const [statusManager] = React.useState(() => new PrivateModuleInstanceStatusManager());
    const context = React.useMemo<StatusContext>(
        () => ({ getStatusManager: () => statusManager, getLogger: () => null as any }),
        [statusManager],
    );
    const entries = usePublishSubscribeTopicValue(statusManager, ModuleInstanceStatusManagerTopic.STATUSES);

    return (
        <div>
            <Contributor context={context} message="First" />
            {props.showSecond && <Contributor context={context} message="Second" />}
            <div data-testid="statuses">{entries.map((entry) => entry.message).join(", ")}</div>
        </div>
    );
}

function Contributor(props: { context: StatusContext; message: string }): React.ReactNode {
    const statusWriter = useStatusWriter(props.context);
    statusWriter.addWarning(props.message);
    return null;
}
