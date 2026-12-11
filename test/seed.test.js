import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import { openDatabase, initializeDatabase } from "../src/db/database.js";
const passwords = {
    customer: randomBytes(6).toString("hex"),
    staff: randomBytes(24).toString("hex"),
    owner: randomBytes(36).toString("hex")
};
const target = { customers:20,staff:20,owners:20,rates:9,orders:36,payments:30,simulatedPayments:30,sessions:0 };

async function fixture(t) {
    const directory = await mkdtemp(path.join(tmpdir(), "printbyte-seed-"));
    t.after(() => rm(directory,{ recursive:true,force:true }));
    delete process.env.SESSION_SECRET;
    for (const [role, password] of Object.entries(passwords)) {
        process.env[`DEMO_${role.toUpperCase()}_PASSWORD`] = password;
    }
    return path.join(directory, "seed.sqlite");
}

test("concurrent initializers seed once, return actual counts and preserve later edits", async t => {
    const dbPath = await fixture(t);
    const db = await openDatabase({ dbPath });
    const other = await openDatabase({ dbPath });
    try {
        const runs = await Promise.all([initializeDatabase(db),initializeDatabase(other)]);
        assert.deepEqual(runs.map(run => run.seedStatus).sort(), ["inserted","skipped"]);
        for (const run of runs) assert.deepEqual(run.counts,target);
        assert.deepEqual(await db.execute("counts"),target);

        const sql = new DatabaseSync(dbPath);
        try {
            assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
            assert.equal(sql.prepare("PRAGMA user_version").get().user_version,3);
            const samples = sql.prepare("SELECT pages,status,contents FROM job_orders LEFT JOIN order_documents ON order_id=id").all();
            for (const row of samples) {
                if (row.status === "completed") assert.equal(row.contents,null);
                else {
                    const pdf = Buffer.from(row.contents).toString("ascii");
                    assert.ok(pdf.startsWith("%PDF-1.4") && pdf.endsWith("%%EOF\n"));
                    assert.equal(pdf.match(/\/Type \/Page\b/g).length,row.pages);
                    assert.ok(pdf.includes("/Count " + row.pages + " "));
                }
            }
            const accounts = sql.prepare("SELECT email,role,password_hash FROM users ORDER BY id").all();
            assert.equal(new Set(accounts.map(row => bcrypt.getSalt(row.password_hash))).size,60);
            for (const {role,password_hash} of accounts) {
                assert.equal(bcrypt.getRounds(password_hash), 10);
                assert.ok(await bcrypt.compare(passwords[role],password_hash));
            }
            assert.equal(await bcrypt.compare("wrong",accounts[0].password_hash),false);
            assert.equal(sql.prepare("SELECT total_centavos FROM job_orders WHERE id=1").get().total_centavos,9000);
            const rates = sql.prepare("SELECT kind,paper_size,color_mode,binding_type,amount_centavos FROM pricing_rates").all();
            assert.deepEqual(Object.fromEntries(rates.map(r => [r.binding_type ?? r.paper_size + "/" + r.color_mode,r.amount_centavos])), {
                "a4/bw":200,"a4/color":500,"short/bw":200,"short/color":500,"long/bw":300,"long/color":700,
                none:0,soft:2500,hard:5000
            });
            const joined = sql.prepare(`SELECT o.*, u.role, p.status AS attempt_status, p.paid_at AS attempt_paid_at,
                p.amount_centavos,p.source,p.provider_ref,p.checkout_url FROM job_orders o JOIN users u
                ON u.id=o.customer_id LEFT JOIN payments p ON p.order_id=o.id`).all();
            assert.equal(joined.length,36);
            assert.equal(joined.filter(o => o.attempt_status === "paid").length,24);
            assert.equal(joined.filter(o => ["failed","cancelled"].includes(o.attempt_status)).length,6);
            for (const o of joined) {
                assert.equal(o.role,"customer");
                assert.equal(o.total_centavos,(o.paper_rate_centavos * o.pages + o.binding_rate_centavos) * o.copies);
                assert.equal(o.paid_at,o.attempt_paid_at);
                assert.equal(o.status === "awaiting_payment", o.paid_at === null);
                assert.equal(o.status === "ready", Boolean(o.claim_code));
                assert.equal(o.status === "completed", Boolean(o.claimed_at));
                assert.equal(o.provider_ref,null);
                assert.equal(o.checkout_url,null);
                if (o.attempt_status) {
                    assert.equal(o.source,"seed");
                    assert.equal(o.amount_centavos,o.total_centavos);
                }
            }

            sql.exec("UPDATE pricing_rates SET amount_centavos=321 WHERE id=1");
            sql.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES(?,?,?,'customer',?)")
                .run("Sample Extra","extra@example.invalid",accounts[0].password_hash,new Date().toISOString());
            sql.exec("UPDATE job_orders SET filename='revised.pdf' WHERE id=36");
            const rerun = await initializeDatabase(db);
            assert.equal(rerun.seedStatus,"skipped");
            assert.deepEqual(rerun.counts,{ ...target,customers:21 });
            assert.equal(sql.prepare("SELECT amount_centavos FROM pricing_rates WHERE id=1").get().amount_centavos,321);
            assert.equal(sql.prepare("SELECT filename FROM job_orders WHERE id=36").get().filename,"revised.pdf");
            assert.deepEqual(sql.prepare("SELECT email,role,password_hash FROM users WHERE id<=60 ORDER BY id").all(),accounts);
            sql.exec("DELETE FROM pricing_rates WHERE id=1");
            await assert.rejects(initializeDatabase(db),{ code:"PARTIAL_DATA" });
            assert.equal((await db.execute("counts")).rates,8);
        } finally {
            sql.close();
        }
    } finally {
        await Promise.all([db.close(),other.close()]);
    }
});

test("unknown or incomplete schema is reported and its contents survive", async t => {
    const dbPath = await fixture(t);
    const sql = new DatabaseSync(dbPath);
    const db = await openDatabase({ dbPath });
    try {
        sql.exec("CREATE TABLE original(value TEXT); INSERT INTO original VALUES('keep')");
        await assert.rejects(initializeDatabase(db),{ code:"INCOMPATIBLE_SCHEMA" });
        sql.exec("PRAGMA user_version=1");
        await assert.rejects(initializeDatabase(db),{ code:"INCOMPATIBLE_SCHEMA" });
        assert.equal(sql.prepare("SELECT value FROM original").get().value,"keep");
        assert.equal(sql.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n,1);
    } finally {
        sql.close();
        await db.close();
    }
});

test("missing, placeholder, unsafe and reused credentials reject fresh seeding without partial data", async t => {
    const dbPath = await fixture(t);
    for (const role of Object.keys(passwords)) {
        const key = `DEMO_${role.toUpperCase()}_PASSWORD`;
        const otherPassword = role === "customer" ? passwords.staff : passwords.customer;
        for (const invalid of [undefined, "   ", "short", `<replace-with-${role}-demo-password>`,
            "change-me-please", "x".repeat(20), "界".repeat(25), otherPassword]) {
            if (invalid === undefined) delete process.env[key];
            else process.env[key] = invalid;
            const db = await openDatabase({ dbPath });
            try {
                await assert.rejects(initializeDatabase(db), error => {
                    assert.equal(error.code, "DEMO_CREDENTIALS");
                    assert.match(error.message, /DEMO_(CUSTOMER|STAFF|OWNER)_PASSWORD/);
                    if (invalid !== otherPassword) assert.ok(error.message.includes(key));
                    if (invalid?.trim()) assert.ok(!error.message.includes(invalid));
                    return true;
                });
            } finally {
                await db.close();
                process.env[key] = passwords[role];
            }
        }
    }
    const sql = new DatabaseSync(dbPath);
    try {
        assert.equal(sql.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n,0);
    } finally {
        sql.close();
    }
});

test("two fresh databases accept the same role passwords across a session-secret change", async t => {
    const dbPath = await fixture(t);
    const sessionKeys = [randomBytes(32).toString("hex"), randomBytes(32).toString("hex")];
    for (const [index, sessionKey] of sessionKeys.entries()) {
        process.env.SESSION_SECRET = sessionKey;
        const file = dbPath + index;
        const db = await openDatabase({ dbPath:file });
        try {
            assert.equal((await initializeDatabase(db)).seedStatus, "inserted");
        } finally {
            await db.close();
        }
        const sql = new DatabaseSync(file, {readOnly:true});
        try {
            for (const [role, password] of Object.entries(passwords)) {
                const {password_hash} = sql.prepare("SELECT password_hash FROM users WHERE email=?")
                    .get(role + "01@example.invalid");
                assert.ok(await bcrypt.compare(password, password_hash));
                assert.equal(await bcrypt.compare(sessionKey, password_hash), false);
                const wrongRole = role === "staff" ? "owner" : "staff";
                assert.equal(await bcrypt.compare(passwords[wrongRole], password_hash), false);
            }
        } finally {
            sql.close();
        }
    }
});

test("v2 preserves PDFs and recorded orders, v1 preserves filename-only orders, and v3 reopens without credentials", async t => {
    const dbPath = await fixture(t);
    const first = await openDatabase({ dbPath });
    try {
        await initializeDatabase(first);
    } finally {
        await first.close();
    }
    const sql = new DatabaseSync(dbPath);
    try {
        // This stored credential predates the next startup, just like a legacy or changed login.
        const existingHash = bcrypt.hashSync(randomBytes(24).toString("hex"), 10);
        sql.prepare("UPDATE users SET password_hash=? WHERE id=1").run(existingHash);
        const readRows = () => ["users","pricing_rates","job_orders","payments","sessions"].map(
            table => sql.prepare("SELECT * FROM " + table + " ORDER BY rowid").all()
        );
        const before = JSON.stringify(readRows());
        const documents = () => sql.prepare("SELECT * FROM order_documents ORDER BY order_id").all();
        const originalDocuments = documents();
        sql.exec("DROP TABLE order_page_selections; PRAGMA user_version=2");
        const v2 = await openDatabase({ dbPath });
        try {
            assert.equal((await initializeDatabase(v2)).schemaVersion,3);
            assert.deepEqual(documents(),originalDocuments);
            assert.equal(JSON.stringify(readRows()) === before,true);
            const legacy = await v2.execute("getOrder",{actorId:1,orderId:1});
            assert.equal(legacy.totalPages,legacy.pages);
            assert.equal(legacy.pageRange,null);
        } finally { await v2.close(); }
        sql.exec("DROP TABLE order_page_selections; DROP TABLE order_documents; PRAGMA user_version=1");
        for (const [role,password] of Object.entries(passwords)) {
            process.env[`DEMO_${role.toUpperCase()}_PASSWORD`] = password + "changed";
        }
        for (const mode of ["changed","absent"]) {
            if (mode === "absent") {
                for (const role of Object.keys(passwords)) delete process.env[`DEMO_${role.toUpperCase()}_PASSWORD`];
            }
            const reopened = await openDatabase({ dbPath });
            try {
                const result = await initializeDatabase(reopened);
                assert.equal(result.seedStatus, "skipped");
                assert.equal(result.schemaVersion,3);
                assert.equal(sql.prepare("SELECT count(*) AS n FROM order_documents").get().n,0);
                assert.deepEqual(result.counts, target);
            } finally {
                await reopened.close();
            }
            assert.ok(before === JSON.stringify(readRows()), "populated database contents changed");
        }
    } finally {
        sql.close();
    }
});
