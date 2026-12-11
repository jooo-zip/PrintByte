import test from "node:test";
import assert from "node:assert/strict";
import { formatPesos, parsePesos, savePesoRate } from "../public/owner-pricing.js";

test("peso text converts exactly through the largest safe centavo amount", () => {
    for (const [text, expected] of [["0", 0], [".01", 1], ["0002.5", 250], ["1.15", 115],
        ["90071992547409.90", Number.MAX_SAFE_INTEGER - 1], ["90071992547409.91", Number.MAX_SAFE_INTEGER]]) {
        assert.equal(parsePesos(text), expected);
        assert.equal(parsePesos(formatPesos(expected)), expected);
    }
    assert.equal(formatPesos(1), "0.01");
    assert.equal(formatPesos(250), "2.50");
});

test("invalid, signed, scientific and unsafe peso inputs are rejected", () => {
    for (const value of [null, 2, "", " ", "-", "-1", "+2", "1e2", "1.005", "1,000", "1.", "NaN",
        "Infinity", "₱2", "2x", "90071992547409.92"]) assert.throws(() => parsePesos(value));
});

test("successful rate update sends integer centavos and restores the editor", async () => {
    const input = { value: "2.5" }, button = {}, response = Promise.withResolvers();
    const saving = savePesoRate(input, button, body => {
        assert.deepEqual(body, { amountCentavos: 250 });
        return response.promise;
    });
    assert.equal(button.disabled, true);
    assert.equal(input.readOnly, true);
    response.resolve({ amountCentavos: 250 });
    await saving;
    assert.equal(input.value, "2.50");
    assert.equal(button.disabled, false);
    assert.equal(input.readOnly, false);
});

test("failed validation or request preserves the typed rate and restores the button", async () => {
    for (const value of ["2e1", "2.50"]) {
        let calls = 0, focused = false;
        const input = { value, focus() { focused = true; } }, button = {};
        await assert.rejects(savePesoRate(input, button, async () => {
            calls++;
            throw Error("Request failed.");
        }), value === "2e1" ? /peso amount/ : /Request failed/);
        assert.equal(calls, value === "2e1" ? 0 : 1);
        assert.equal(input.value, value);
        assert.equal(focused, true);
        assert.equal(input.readOnly, false);
        assert.equal(button.disabled, false);
    }
});
