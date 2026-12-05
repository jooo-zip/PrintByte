import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync, constants } from "node:sqlite";
import { openDatabase } from "../src/db/database.js";
import { initializeConnection } from "../src/db/worker.js";
import { randomBytes } from "node:crypto";

const schema = await readFile(new URL("../src/db/schema.sql", import.meta.url), "utf8");
const date = "2026-12-06T00:00:00.000Z";
const hash = "x".repeat(60); // Schema-only fixture. Seed tests verify real bcrypt hashes.
let sql;
beforeEach(() => {
    sql = new DatabaseSync(":memory:");
    sql.exec(schema);
    sql.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES(?,?,?,?,?)")
        .run("Fictional Customer", "fixture@example.invalid", hash, "customer", date);
});
afterEach(() => sql.close());

function order(customer = 1, filename = "test.pdf") {
    return sql.prepare(`INSERT INTO job_orders(customer_id,filename,paper_size,color_mode,pages,copies,
        binding_type,paper_rate_centavos,binding_rate_centavos,total_centavos,status,created_at,updated_at)
        VALUES(?,?,'a4','bw',10,2,'soft',200,2500,9000,'awaiting_payment',?,?)`)
        .run(customer, filename, date, date).lastInsertRowid;
}

test("schema has five STRICT tables, normalized unique accounts and UTC dates", () => {
    const tables = sql.prepare("SELECT strict FROM pragma_table_list WHERE name NOT LIKE 'sqlite_%'").all();
    assert.equal(tables.length, 5);
    assert.ok(tables.every(row => row.strict === 1));
    const insert = sql.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES('Sample',?,?,?,?)");
    for (const [email, role, time] of [
        ["fixture@example.invalid","customer",date], [" Upper@invalid ","customer",date],
        ["new@invalid","manager",date], ["new@invalid","staff","yesterday"]
    ]) assert.throws(() => insert.run(email, hash, role, time));
});

test("rate shapes, NULL fields, uniqueness even when inactive and safe money", () => {
    const rate = sql.prepare("INSERT INTO pricing_rates(kind,paper_size,color_mode,binding_type,amount_centavos,updated_at) VALUES(?,?,?,?,?,?)");
    rate.run("paper", "long", "color", null, 700, date);
    rate.run("binding", null, null, "none", 0, date);
    sql.exec("UPDATE pricing_rates SET active=0");
    for (const args of [
        ["paper","long","color",null,700], ["binding",null,null,"none",0],
        ["paper",null,"bw",null,1], ["paper","a4",null,null,1], ["paper","a4","bw","soft",1],
        ["binding",null,null,null,1], ["binding","a4",null,"hard",1],
        ["binding",null,null,"soft",-1], ["binding",null,null,"soft",1.5],
        ["binding",null,null,"soft",9007199254740992n]
    ]) assert.throws(() => rate.run(...args, date));
    rate.run("binding", null, null, "soft", Number.MAX_SAFE_INTEGER, date);
});

test("bound filenames round-trip literally, with limits, snapshots and customer ownership", () => {
    const filename = "Student's [revision 2]; final.pdf";
    const id = order(1, filename);
    assert.deepEqual({ ...sql.prepare("SELECT filename,total_centavos FROM job_orders WHERE id=?").get(id) },
        { filename, total_centavos: 9000 });
    assert.throws(() => order(999));
    assert.throws(() => order(1, "a".repeat(256)));
    order(1, "a".repeat(255));
    const edit = sql.prepare("UPDATE job_orders SET pages=?, copies=?, total_centavos=? WHERE id=?");
    edit.run(1, 1, 2700, id);
    edit.run(1000, 100, 20250000, id);
    for (const args of [[0,1,2500],[1001,1,202700],[1,101,272700],[1,0,0],[1.5,1,2800],[1,1,1]]) {
        assert.throws(() => edit.run(...args, id));
    }
    assert.throws(() => sql.exec("UPDATE job_orders SET paper_rate_centavos=9007199254740991"));
    sql.exec("UPDATE users SET role='staff'");
    assert.throws(() => order());
    sql.exec("UPDATE users SET role='customer', active=0");
    assert.throws(() => order());
});

test("attempt history allows terminal retries, blocks pending/paid overlap and enforces terms", () => {
    order();
    const add = sql.prepare(`INSERT INTO payments(order_id,attempt_ref,status,amount_centavos,currency,source,created_at,updated_at,paid_at)
        VALUES(1,?,?,?,'PHP','seed',?,?,?)`);
    const attempt = (ref, status, amount=9000) => add.run(ref,status,amount,date,date,status === "paid" ? date : null);
    attempt("first","failed");
    attempt("second","pending");
    assert.throws(() => attempt("third","pending"));
    assert.throws(() => attempt("paid","paid"));
    sql.exec("UPDATE payments SET status='cancelled' WHERE attempt_ref='second'");
    assert.throws(() => attempt("first","pending"));
    assert.throws(() => attempt("wrong","failed",1));
    attempt("third","paid");
    assert.throws(() => sql.exec("UPDATE payments SET status='pending',paid_at=NULL WHERE status='paid'"));
    assert.throws(() => attempt("fourth","pending"));
    assert.throws(() => attempt("fourth","paid"));
    assert.throws(() => sql.exec("UPDATE payments SET provider_ref='simulated'"));
    assert.throws(() => sql.exec("UPDATE payments SET amount_centavos=42"));
    assert.throws(() => sql.exec("DELETE FROM job_orders"));
    assert.throws(() => sql.exec("DELETE FROM payments"));
});

test("claim states, chronology, session FK, expiry format and JSON shape are checked", () => {
    order();
    assert.throws(() => sql.exec("UPDATE job_orders SET status='ready'"));
    const ready = sql.prepare("UPDATE job_orders SET status='ready',paid_at=?,claim_code=?");
    ready.run(date, "test-only-claim");
    assert.throws(() => sql.exec("UPDATE job_orders SET status='completed'"));
    sql.prepare("UPDATE job_orders SET status='completed',claim_code=NULL,claimed_at=?").run(date);
    const session = sql.prepare("INSERT INTO sessions VALUES(?,?,?,?)");
    session.run("fixture",1,"{}",date);
    assert.throws(() => session.run("bad",9,"{}",date));
    assert.throws(() => session.run("bad",1,"[]",date));
    assert.throws(() => session.run("bad",1,"{}","tomorrow"));
});

test("initialization rolls back schema and earlier inserts if a later seed write fails", () => {
    const fresh = new DatabaseSync(":memory:");
    for (const role of ["CUSTOMER", "STAFF", "OWNER"]) {
        process.env[`DEMO_${role}_PASSWORD`] = randomBytes(24).toString("hex");
    }
    let denied = false;
    try {
        fresh.setAuthorizer((action, table) => {
            if (action === constants.SQLITE_INSERT && table === "payments") {
                denied = true;
                return constants.SQLITE_DENY;
            }
            return constants.SQLITE_OK;
        });
        assert.throws(() => initializeConnection(fresh));
        assert.ok(denied);
        assert.equal(fresh.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n, 0);
        assert.equal(fresh.prepare("PRAGMA user_version").get().user_version, 0);
    } finally {
        fresh.close();
    }
});

test("worker startup errors reject, closed handles reject, and close can be repeated", async t => {
    const directory = await mkdtemp(path.join(tmpdir(),"printbyte-worker-"));
    await assert.rejects(openDatabase({ dbPath:"" }), /database path/);
    t.after(() => rm(directory,{ recursive:true,force:true }));
    await assert.rejects(openDatabase({ dbPath:directory }), { code:"WORKER_FAILED" });
    const db = await openDatabase({ dbPath:":memory:" });
    await assert.rejects(db.execute("arbitrary"), { code:"UNKNOWN_OPERATION" });
    await assert.rejects(db.execute("counts"), /Database operation failed/);
    await Promise.all([db.close(), db.close()]);
    await assert.rejects(db.execute("counts"), { code:"WORKER_CLOSED" });
});

test("timeout rejects all queued calls and stops accepting writes", async t => {
    const directory = await mkdtemp(path.join(tmpdir(),"printbyte-timeout-"));
    t.after(() => rm(directory,{ recursive:true,force:true }));
    const dbPath = path.join(directory,"lock.sqlite");
    const db = await openDatabase({ dbPath, timeoutMs:100 });
    const lock = new DatabaseSync(dbPath);
    lock.exec("BEGIN IMMEDIATE");
    try {
        const results = await Promise.allSettled([db.execute("initialize"), db.execute("counts")]);
        assert.ok(results.every(r => r.status === "rejected" && r.reason.code === "WORKER_TIMEOUT"));
        await assert.rejects(db.execute("initialize"), { code:"WORKER_TIMEOUT" });
    } finally {
        lock.close();
        await db.close();
    }
});
