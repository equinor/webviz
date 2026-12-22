import { describe, expect, test } from "vitest";

import { makeRealizationRugTrace } from "@modules/_shared/utils/plotly/rugTrace";

describe("rugTrace", () => {
    test("rug trace enlarges the highlighted tick and lightens the others", () => {
        const make = (highlightedRealization: number | null) =>
            makeRealizationRugTrace({
                values: [1, 2, 3],
                realizations: [4, 5, 6],
                color: "rgb(0, 0, 0)",
                highlightedRealization,
                y: -2,
                hovertemplate: "",
            });
        const marker = make(5).marker as { color: string[]; size: number[] };
        expect(marker.size[1]).toBeGreaterThan(marker.size[0]);
        expect(marker.color[1]).toBe("rgb(0, 0, 0)");
        expect(marker.color[0]).not.toBe("rgb(0, 0, 0)");

        const plain = make(null).marker as { color: string[]; size: number[] };
        expect(new Set(plain.color)).toEqual(new Set(["rgb(0, 0, 0)"]));
        expect(new Set(plain.size).size).toBe(1);

        const notInTrace = make(99).marker as { color: string[]; size: number[] };
        expect(new Set(notInTrace.color).size).toBe(1);
        expect(notInTrace.color[0]).not.toBe("rgb(0, 0, 0)");
        expect(new Set(notInTrace.size).size).toBe(1);
    });
});
