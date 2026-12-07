// Run explicitly after implementing the UI rules. Add your own cases and messages.
import assert from "node:assert/strict";
import { fieldIssue, roleNote } from "../public/account-rules.js";
import { randomBytes } from "node:crypto";
const valid = { name:"Campus Reader", email:"reader@example.invalid", password:randomBytes(16).toString("hex") };
assert.equal(fieldIssue("register",valid),null);
assert.equal(fieldIssue("register",{ ...valid, name:"   " })?.field,"name");
assert.equal(fieldIssue("register",{ ...valid, password:"界".repeat(25) })?.field,"password");
assert.equal(new Set(["customer","staff","owner"].map(roleNote)).size,3);
console.log("Student UI acceptance checks passed.");
