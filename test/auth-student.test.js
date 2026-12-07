import test from "node:test";
import assert from "node:assert/strict";
import { fieldIssue, roleNote } from "../public/account-rules.js";

test("registration rejects a blank name", () => {
    const result = fieldIssue("register", {
        name: "   ",
        email: "reader@example.com",
        password: "password123"
    });

    assert.equal(result.field, "name");
});

test("registration rejects names over 100 characters", () => {
    const result = fieldIssue("register", {
        name: "A".repeat(101),
        email: "reader@example.com",
        password: "password123"
    });

    assert.equal(result.field, "name");
});

test("email validation accepts normalized email addresses", () => {
    const result = fieldIssue("login", {
        email: " Reader@Example.com ",
        password: "password123"
    });

    assert.equal(result, null);
});

test("invalid email addresses are rejected", () => {
    const result = fieldIssue("login", {
        email: "invalid-email",
        password: "password123"
    });

    assert.equal(result.field, "email");
});

test("passwords shorter than 8 characters are rejected", () => {
    const result = fieldIssue("login", {
        email: "reader@example.com",
        password: "short"
    });

    assert.equal(result.field, "password");
});

test("passwords exceeding 72 UTF-8 bytes are rejected", () => {
    const result = fieldIssue("login", {
        email: "reader@example.com",
        password: "ç•Œ".repeat(25)
    });

    assert.equal(result.field, "password");
});

test("valid registration details are accepted", () => {
    const result = fieldIssue("register", {
        name: "Campus Reader",
        email: "reader@example.com",
        password: "password123"
    });

    assert.equal(result, null);
});

test("each account role has a different description", () => {
    const descriptions = ["customer", "staff", "owner"].map(roleNote);

    assert.equal(new Set(descriptions).size, 3);
});
