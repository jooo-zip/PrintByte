import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { filterQueue } from "../public/queue-filter.js";
const rows = [
    { id: 1, status: "queued", paidAt: "2026-12-06T10:00:00Z" },
    { id: 2, status: "printing", paidAt: "2026-12-06T10:01:00Z" },
    { id: 3, status: "queued", paidAt: "2026-12-06T10:00:00Z" },
    { id: 4, status: "ready", paidAt: "2026-12-06T10:02:00Z" }
];

test("Filters mixed stages correctly", () => {
    assert.deepEqual(filterQueue(rows, "printing"), [rows[1]]);
});

test("Preserves FIFO order for equal-time jobs", () => {
    assert.deepEqual(filterQueue(rows, "queued"), [rows[0], rows[2]]);
});

test("Returns all stages", () => {
    assert.deepEqual(filterQueue(rows, "all"), rows);
});

test("Operations dropdown sends the All stages value understood by the queue filter", async () => {
    const html = await readFile(new URL("../public/operations.html", import.meta.url), "utf8");
    const select = html.match(/<select\b[^>]*\bid=["']stage["'][^>]*>([\s\S]*?)<\/select>/i);
    assert.ok(select, "Queue stage dropdown must exist");
    const option = select[1].match(/<option\b[^>]*\bvalue=["']([^"']*)["'][^>]*>\s*All stages\s*<\/option>/i);
    assert.ok(option, "All stages option must have a value");
    assert.deepEqual(filterQueue(rows, option[1]), rows);
});

test("Returns empty array when no stage matches", () => {
    assert.deepEqual(filterQueue(rows, "completed"), []);
});

test("Does not modify original input", () => {
    const original = structuredClone(rows);
    filterQueue(rows, "queued");
    assert.deepEqual(rows, original);
});
