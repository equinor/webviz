import React from "react";

import { REALIZATION_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/realization";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";
import { DataProviderRegistry } from "@modules/_shared/DataProviderFramework/dataProviders/DataProviderRegistry";
import {
    DataProviderStatus,
    DataProviderTopic,
} from "@modules/_shared/DataProviderFramework/framework/DataProvider/DataProvider";
import { DataProviderComponent } from "@modules/_shared/DataProviderFramework/framework/DataProvider/DataProviderComponent";
import { DataProviderManagerTopic } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManager";
import {
    VisualizationAssembler,
    type VisualizationTarget,
} from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";

import { makeDataProviderManager } from "../../utils/dataProviderFramework/manager";
import { resetTestBackend } from "../../utils/dataProviderFramework/testBackend";
import { SURFACE_PROVIDER_TYPE } from "../../utils/dataProviderFramework/testProviders";

export function ProviderDashboardStatusHarness(): React.ReactNode {
    const [state] = React.useState(() => {
        const backend = resetTestBackend();
        backend.catalogues["field-a"] = { depth: { "Top reservoir": [1, 2] } };

        const manager = makeDataProviderManager({ fieldId: "field-a" });
        const realization = manager.getDashboardSettingsService().addSetting(REALIZATION_DASHBOARD_SETTING);
        realization.registerConstraintSource("other").updateConstraints([3]);
        const provider = DataProviderRegistry.makeDataProvider(SURFACE_PROVIDER_TYPE, manager, "Surface");
        manager.getGroupDelegate().appendChild(provider);
        return { manager, provider, realization };
    });
    const status = usePublishSubscribeTopicValue(state.provider, DataProviderTopic.STATUS);
    usePublishSubscribeTopicValue(state.manager, DataProviderManagerTopic.GUI_STATE_REVISION);
    const messages =
        status === DataProviderStatus.DASHBOARD_SETTING_UNAVAILABLE
            ? new VisualizationAssembler<VisualizationTarget.DECK_GL>().make(state.manager)
                  .aggregatedDashboardSettingMessages
            : [];

    React.useEffect(() => () => state.manager.beforeDestroy(), [state]);

    return (
        <div>
            <button onClick={() => state.realization.setValue(3)}>Unavailable</button>
            <button onClick={() => state.realization.setValue(1)}>Available</button>
            <output data-testid="provider-status">{status}</output>
            <output data-testid="dashboard-messages">{messages.map((entry) => entry.message).join(", ")}</output>
            <DataProviderComponent dataProvider={state.provider} />
        </div>
    );
}
