import { describe, expect, test } from "vitest";

import { makeVectorStatusDetails, summarizeVectorsPerEnsemble } from "@modules/SimulationTimeSeries/utils/statusUtils";
import { joinStringArrayToHumanReadableString } from "@modules/SimulationTimeSeries/utils/stringUtils";
import { scaleHexColorLightness } from "@modules/SimulationTimeSeries/view/utils/colorUtils";


describe("Test of utility functions for SimulationTimeSeriesMatrix module", () => {
    test("Test join string array to human readable string", () => {
        expect(joinStringArrayToHumanReadableString(["a", "b", "c"])).toBe("a, b and c");
        expect(joinStringArrayToHumanReadableString(["a"])).toBe("a");
        expect(joinStringArrayToHumanReadableString([])).toBe("");
        expect(joinStringArrayToHumanReadableString(["a", "b"])).toBe("a and b");
    });

    test("Test color scaling", () => {
        expect(scaleHexColorLightness("#ff0000", 1.0)).toBe("#ff0000");
    });

    test("Summarizes vector statuses per ensemble, listing each vector once", () => {
        const items = [
            { message: "FOPT warning 1", additionalInfo: makeVectorStatusDetails("FOPT", "Ens A") },
            { message: "FOPT warning 2", additionalInfo: makeVectorStatusDetails("FOPT", "Ens A") },
            { message: "FWPT warning", additionalInfo: makeVectorStatusDetails("FWPT", "Ens A") },
            { message: "FGPT warning", additionalInfo: makeVectorStatusDetails("FGPT", "Ens B") },
        ];

        expect(summarizeVectorsPerEnsemble(items, "in")).toBe("FOPT and FWPT in Ens A; FGPT in Ens B");
    });
});
