import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HoverService, HoverTopic } from "@framework/HoverService";

const HOVERING_MODULE_ID = "hovering-module";
const OTHER_MODULE_ID = "other-module";

function recordValuesSeenByOtherModule(hoverService: HoverService): (number | null)[] {
    const seenValues: (number | null)[] = [];
    let lastSeenValue = hoverService.getTopicValue(HoverTopic.TIMESTAMP, OTHER_MODULE_ID);

    hoverService.getPublishSubscribeDelegate().subscribe(HoverTopic.TIMESTAMP, function recordChangedValue() {
        const value = hoverService.getTopicValue(HoverTopic.TIMESTAMP, OTHER_MODULE_ID);
        if (value !== lastSeenValue) {
            seenValues.push(value);
            lastSeenValue = value;
        }
    });

    return seenValues;
}

describe("HoverService", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("does not publish values to other modules that were replaced right away", () => {
        const hoverService = new HoverService();
        const seenValues = recordValuesSeenByOtherModule(hoverService);

        // Moving the mouse across points makes Plotly emit unhover and hover back to back
        for (let timestampUtcMs = 1000; timestampUtcMs < 1040; timestampUtcMs++) {
            hoverService.updateHoverValue(HoverTopic.TIMESTAMP, null, HOVERING_MODULE_ID);
            hoverService.updateHoverValue(HoverTopic.TIMESTAMP, timestampUtcMs, HOVERING_MODULE_ID);
            vi.advanceTimersByTime(16);
        }
        vi.runAllTimers();

        expect(seenValues.length).toBeGreaterThan(1);
        expect(seenValues).not.toContain(null);
        expect(seenValues.at(-1)).toBe(1039);
    });

    it("publishes the latest value immediately when flushed", () => {
        const hoverService = new HoverService();

        hoverService.updateHoverValue(HoverTopic.TIMESTAMP, 1000, HOVERING_MODULE_ID);
        hoverService.updateHoverValue(HoverTopic.TIMESTAMP, 2000, HOVERING_MODULE_ID);
        expect(hoverService.getTopicValue(HoverTopic.TIMESTAMP, OTHER_MODULE_ID)).toBeNull();

        hoverService.flushTopics(HoverTopic.TIMESTAMP);
        expect(hoverService.getTopicValue(HoverTopic.TIMESTAMP, OTHER_MODULE_ID)).toBe(2000);
    });
});
