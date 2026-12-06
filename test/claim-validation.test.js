import test from "node:test";
import assert from "node:assert/strict";
import { isValidClaimCode } from "../public/claim-validation.js";

test("Rejects empty claim code", () => {
    assert.equal(isValidClaimCode(""), false);
});

test("Rejects short claim code", () => {
    assert.equal(isValidClaimCode("abc123"), false);
});

test("Rejects uppercase claim code", () => {
    assert.equal(isValidClaimCode("A".repeat(32)), false);
});

test("Rejects invalid hexadecimal characters", () => {
    assert.equal(isValidClaimCode("g".repeat(32)), false);
});

test("Accepts valid claim code format", () => {
    assert.equal(
        isValidClaimCode("0123456789abcdef0123456789abcdef"),
        true
    );
});

test("Rejects excessively long claim code", () => {
    assert.equal(isValidClaimCode("a".repeat(33)), false);
});