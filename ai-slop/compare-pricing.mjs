import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { initializeDatabase, openDatabase } from "../src/db/database.js";

// Runs inside the browser, after the original deferred app.js has initialized the form.
function exerciseBaseline() {
    const byId = id => document.getElementById(id);
    function enter(pages, copies, binding = "none") {
        byId("pages").value = pages;
        byId("copies").value = copies;
        byId("binding").value = binding;
        byId("copies").dispatchEvent(new Event("input", { bubbles: true }));
        return [byId("total").textContent, byId("review").disabled, byId("error").hidden];
    }
    const results = {
        basic: enter(10, 2), bound: enter(10, 2, "spiral"),
        invalid: [enter("", 2), enter(0, 2), enter(1.5, 2), enter(10, 10000)],
        limits: [enter(1, 1), enter(9999, 1), enter(1, 9999)]
    };
    const output = document.createElement("pre");
    output.id = "observations";
    output.textContent = JSON.stringify(results);
    document.body.append(output);
}

describe("Original USD calculator in headless Chromium", () => {
    let results;
    before(async () => {
        const dir = await mkdtemp(path.join(tmpdir(), "printbyte-comparison-"));
        try {
            const source = new URL("./baseline/", import.meta.url);
            for (const file of ["app.js", "styles.css"])
                await copyFile(new URL(file, source), path.join(dir, file));
            const html = await readFile(new URL("index.html", source), "utf8");
            await writeFile(path.join(dir, "driver.js"), "(" + exerciseBaseline.toString() + ")();");
            const page = path.join(dir, "index.html");
            await writeFile(page, html.replace("</head>", '<script defer src="driver.js"></script></head>'));
            const browser = process.env.PRINTBYTE_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
            const { stdout } = await promisify(execFile)(browser, [
                "--headless=new", "--disable-background-networking", "--disable-sync", "--no-first-run",
                "--disable-extensions", "--user-data-dir=" + path.join(dir, "profile"), "--dump-dom", pathToFileURL(page).href
            ], { windowsHide: true, timeout: 30000 });
            const output = stdout.match(/<pre id="observations">([^<]+)<\/pre>/);
            assert.ok(output, "Browser did not render the observations");
            results = JSON.parse(output[1]);
        } finally {
            await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        }
    });
    it("A4 mono, ten pages and two copies costs USD 2.00", () => {
        assert.deepEqual(results.basic, ["$2.00", false, true]);
    });
    it("spiral binding on both copies gives USD 6.00", () => {
        assert.deepEqual(results.bound, ["$6.00", false, true]);
    });
    it("blank, zero, fractional or excessive quantities hide the price and disable review", () => {
        for (const state of results.invalid) assert.deepEqual(state, ["—", true, false]);
    });
    it("accepts one and 9,999 at its page and copy limits", () => {
        assert.deepEqual(results.limits, ["$0.10", "$999.90", "$999.90"].map(total => [total, false, true]));
    });
});

describe("PrintByte PHP pricing through the SQLite worker", () => {
    let db;
    before(async () => {
        for (const role of ["CUSTOMER", "STAFF", "OWNER"]) process.env["DEMO_" + role + "_PASSWORD"] = randomUUID();
        db = await openDatabase({ dbPath: ":memory:" });
        await initializeDatabase(db);
    });
    after(async () => { await db?.close(); });
    const quote = (changes = {}) => db.execute("quote", { actorId: 1, input: {
        paperSize: "a4", colorMode: "bw", totalPages: 10, pageMode: "all", copies: 2, bindingType: "none", ...changes
    } });
    it("A4 mono, ten pages and two copies costs PHP 40.00", async () => {
        const result = await quote();
        assert.equal(result.currency, "PHP");
        assert.equal(result.totalCentavos, 4000);
    });
    it("soft binding gives PHP 90.00 for all pages and PHP 78.00 for seven selected pages", async () => {
        assert.equal((await quote({ bindingType: "soft" })).totalCentavos, 9000);
        assert.equal((await quote({ bindingType: "soft", pageMode: "custom", pageRange: "1-3, 5, 8-10" })).totalCentavos, 7800);
    });
    it("rejects blank, zero, fractional or excessive quantities and overlapping ranges", async () => {
        for (const changes of [{ totalPages: "" }, { totalPages: 0 }, { totalPages: 1.5 }, { copies: 101 },
            { totalPages: 1001 }, { pageMode: "custom", pageRange: "1-3, 3" }])
            await assert.rejects(quote(changes), { code: "INVALID" });
    });
    it("accepts one and its upper bounds of 1,000 pages and 100 copies", async () => {
        assert.equal((await quote({ totalPages: 1, copies: 1 })).totalCentavos, 200);
        assert.equal((await quote({ totalPages: 1000, copies: 100 })).totalCentavos, 20000000);
    });
});
