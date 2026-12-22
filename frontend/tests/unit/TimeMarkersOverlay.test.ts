import { describe, expect, it } from "vitest";

import { clampBadgeCenterPx } from "@modules/_shared/components/TimeSeriesPlotWithMarker/_components/timeMarkersOverlay";

describe("clampBadgeCenterPx", () => {
    it("keeps the center when the badge fits inside the area", () => {
        expect(clampBadgeCenterPx(100, 20, 0, 200)).toBe(100);
    });

    it("shifts the badge inwards near the area edges", () => {
        expect(clampBadgeCenterPx(5, 20, 0, 200)).toBe(20);
        expect(clampBadgeCenterPx(195, 20, 0, 200)).toBe(180);
    });

    it("centers the badge when it is wider than the area", () => {
        expect(clampBadgeCenterPx(10, 80, 0, 100)).toBe(50);
    });
});
