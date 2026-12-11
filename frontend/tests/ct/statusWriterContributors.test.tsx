import { expect, test } from "@playwright/experimental-ct-react";

import { StatusWriterContributorsHarness } from "./support/StatusWriterContributorsHarness";

test("keeps the statuses of each status writer, and removes only an unmounted writer's", async ({ mount }) => {
    const component = await mount(<StatusWriterContributorsHarness showSecond />);
    await expect(component.getByTestId("statuses")).toHaveText("First, Second");

    await component.update(<StatusWriterContributorsHarness showSecond={false} />);
    await expect(component.getByTestId("statuses")).toHaveText("First");
});
