import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { samplePdf } from "./sample-pdf.js";

function readDemoPasswords() {
    const passwords = new Map();
    for (const role of ["customer", "staff", "owner"]) {
        const key = `DEMO_${role.toUpperCase()}_PASSWORD`;
        const value = process.env[key] ?? "";
        const placeholder = /change[-_ ]?me|replace[-_ ]?(me|with)|placeholder|your[-_ ]?(demo[-_ ]?)?password|^<.*>$|^password[\d\W]*$/i;
        if (Array.from(value).length < 12 || Buffer.byteLength(value) > 72 ||
            value !== value.trim() || /\p{Cc}/u.test(value) || /^(.)\1+$/u.test(value) || placeholder.test(value)) {
            const message = `Set ${key} to a private demo password of at least 12 characters and at most 72 UTF-8 bytes. Avoid placeholders, repeated characters, controls and outer whitespace.`;
            throw Object.assign(new Error(message), { code: "DEMO_CREDENTIALS", publicMessage: message });
        }
        if ([...passwords.values()].includes(value)) {
            const message = `Set ${key} to a different password for each demo role.`;
            throw Object.assign(new Error(message), { code: "DEMO_CREDENTIALS", publicMessage: message });
        }
        passwords.set(role, value);
    }
    return passwords;
}

// Called only in the worker, inside the initialization transaction.
export function insertSamples(connection) {
    const passwords = readDemoPasswords();
    const start = Date.now() - 4 * 60 * 60 * 1000;
    const timestamp = (minutes) => new Date(start + minutes * 60000).toISOString();
    const addUser = connection.prepare(
        "INSERT INTO users(name,email,password_hash,role,created_at) VALUES(?,?,?,?,?)"
    );
    const customers = [];
    for (const [role, password] of passwords) {
        for (let i = 1; i <= 20; i++) {
            const email = role + String(i).padStart(2, "0") + "@example.invalid";
            const hash = bcrypt.hashSync(password, 10);
            const result = addUser.run("Demo " + role + " " + i, email, hash, role, timestamp(0));
            if (role === "customer") customers.push(result.lastInsertRowid);
        }
    }

    const addRate = connection.prepare(
        "INSERT INTO pricing_rates(kind,paper_size,color_mode,binding_type,amount_centavos,updated_at) VALUES(?,?,?,?,?,?)"
    );
    const paperRates = [
        ["a4", "bw", 200], ["a4", "color", 500], ["short", "bw", 200],
        ["short", "color", 500], ["long", "bw", 300], ["long", "color", 700]
    ];
    const bindings = [["soft", 2500], ["none", 0], ["hard", 5000]];
    for (const [size, color, amount] of paperRates) {
        addRate.run("paper", size, color, null, amount, timestamp(0));
    }
    for (const [type, amount] of bindings) {
        addRate.run("binding", null, null, type, amount, timestamp(0));
    }

    const addOrder = connection.prepare(`
        INSERT INTO job_orders(customer_id,filename,paper_size,color_mode,pages,copies,binding_type,
            paper_rate_centavos,binding_rate_centavos,total_centavos,status,created_at,updated_at,
            paid_at,claim_code,claimed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const addPayment = connection.prepare(`
        INSERT INTO payments(order_id,attempt_ref,status,amount_centavos,currency,source,created_at,updated_at,paid_at)
        VALUES(?,?,?,?,'PHP','seed',?,?,?)`);
    for (let i = 0; i < 36; i++) {
        const [size, color, pageRate] = paperRates[i % paperRates.length];
        const [binding, bindingRate] = bindings[i % bindings.length];
        const pages = 10 + i;
        const copies = 2;
        const total = (pageRate * pages + bindingRate) * copies;
        const status = i < 24 ? ["queued", "printing", "ready", "completed"][i % 4] : "awaiting_payment";
        const created = timestamp(1 + i * 4);
        const attempted = timestamp(2 + i * 4);
        const resolved = timestamp(3 + i * 4);
        const updated = timestamp(4 + i * 4);
        const paid = i < 24 ? resolved : null;
        const code = status === "ready" ? randomBytes(16).toString("hex") : null;
        const claimed = status === "completed" ? updated : null;
        const order = addOrder.run(customers[i % customers.length], "Sample-" + (i + 1) + ".pdf",
            size, color, pages, copies, binding, pageRate, bindingRate, total,
            status, created, updated, paid, code, claimed);
        if (status !== "completed") {
            connection.prepare("INSERT INTO order_documents(order_id,contents) VALUES(?,?)")
                .run(order.lastInsertRowid, samplePdf(pages));
        }
        if (i < 30) {
            const attemptStatus = paid ? "paid" : ["failed", "cancelled"][i % 2];
            addPayment.run(order.lastInsertRowid, "demo-attempt-" + (i + 1), attemptStatus,
                total, attempted, resolved, paid);
        }
    }
}

if (import.meta.main) {
    const { loadEnvironment, openDatabase, initializeDatabase } = await import("./database.js");
    let db;
    try {
        loadEnvironment();
        db = await openDatabase();
        console.log(JSON.stringify(await initializeDatabase(db)));
    } catch (error) {
        console.error("Seed failed.", error.publicMessage ?? "Check local database configuration.");
        process.exitCode = 1;
    } finally {
        await db?.close();
    }
}
