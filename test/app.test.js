import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { startServer } from "../src/server.js";

test("normal startup reads local env, seeds before listening and preserves sanitized HTTP behavior", async t => {
    const cwd = process.cwd();
    const directory = await mkdtemp(path.join(tmpdir(),"printbyte-http-"));
    const original = {};
    const demoKeys = ["DEMO_CUSTOMER_PASSWORD","DEMO_STAFF_PASSWORD","DEMO_OWNER_PASSWORD"];
    for (const key of ["DB_PATH","PORT","SESSION_SECRET","NODE_ENV", ...demoKeys]) {
        original[key] = process.env[key];
        delete process.env[key];
    }
    process.chdir(directory);
    t.after(async () => {
        process.chdir(cwd);
        for (const [key,value] of Object.entries(original)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        await rm(directory,{ recursive:true,force:true });
    });
    const credentials = [...demoKeys, "SESSION_SECRET"].map(key => key + "=" + randomBytes(24).toString("hex"));
    await writeFile(".env", ["PORT=0","DB_PATH=fixture.sqlite",...credentials].join("\n"));
    const logs = [];
    t.mock.method(console,"log",(...parts) => logs.push(parts.join(" ")));
    t.mock.method(console,"error",(...parts) => logs.push(parts.join(" ")));
    const { server, close } = await startServer();
    try {
        const sql = new DatabaseSync("fixture.sqlite",{readOnly:true});
        try { assert.equal(sql.prepare("SELECT count(*) AS n FROM users").get().n,60); }
        finally { sql.close(); }
        const base = "http://127.0.0.1:" + server.address().port;
        const home = await fetch(base + "/");
        assert.equal(home.status,200);
        const signedOut = await fetch(base + "/api/auth/me");
        assert.equal(signedOut.status,401);
        assert.match(home.headers.get("content-type"),/text\/html/);
        assert.match(await home.text(),/PrintByte/);
        assert.equal(home.headers.get("x-content-type-options"),"nosniff");
        const health = await fetch(base + "/api/health?opaque=AUDIT_MARKER");
        assert.equal(health.status,200);
        const body = await health.json();
        assert.equal(body.status,"healthy");
        assert.ok(Number.isFinite(Date.parse(body.timestamp)));
        const missing = await fetch(base + "/AUDIT_MARKER");
        assert.equal(missing.status,404);
        assert.deepEqual(await missing.json(),{error:"Route not found"});
        const malformed = await fetch(base + "/", {method:"POST",headers:{"content-type":"application/json"},body:"AUDIT_MARKER"});
        assert.equal(malformed.status,400);
        assert.deepEqual(await malformed.json(),{error:"Invalid request"});
        assert.ok(logs.some(line => line.includes("GET /api/health 200")));
        assert.ok(logs.every(line => !line.includes("AUDIT_MARKER")));
    } finally {
        await Promise.all([close(),close()]);
    }
});
