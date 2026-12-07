import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { openDatabase, initializeDatabase } from "../src/db/database.js";
import { createAuthRouter } from "../src/routes/auth.js";
import { requireUser, allowRoles } from "../src/middleware/auth.js";

test("auth reference uses the real worker and a disposable session store", async t => {
    const dir = await mkdtemp(path.join(tmpdir(), "printbyte-auth-"));
    const file = path.join(dir, "fixture.sqlite");
    const roles = ["customer","staff","owner"];
    const passwords = {};
    for (const role of roles) {
        passwords[role] = randomBytes(24).toString("hex");
        process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"] = passwords[role];
    }
    const db = await openDatabase({ dbPath: file });
    let sql, server;
    t.after(async () => {
        if (server) await new Promise(resolve => server.close(resolve));
        sql?.close();
        await db.close();
        await rm(dir, { recursive: true, force: true });
    });
    await initializeDatabase(db);
    sql = new DatabaseSync(file, { timeout: 30000 });
    const app = express();
    app.use(express.json());
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const router = createAuthRouter({ db, appUrl: origin, secret: randomBytes(32).toString("hex"), secure: false });
    // This test-only route exercises the guard without adding an application API.
    router.get("/owner-fixture", requireUser(db), allowRoles("owner"), (req,res) => res.sendStatus(204));
    app.use("/api/auth", router);
    const send = (method, action, { body, cookie, sender = origin } = {}) => {
        const headers = {};
        if (sender) headers.Origin = sender;
        if (cookie) headers.Cookie = cookie;
        if (body) headers["Content-Type"] = "application/json";
        return fetch(origin + "/api/auth/" + action, { method, headers, body: body && JSON.stringify(body) });
    };
    const login = (role, cookie) => send("POST","login",{cookie,body:{
        email: role + "01@example.invalid", password: passwords[role]
    }});
    const cookieOf = res => res.headers.get("set-cookie")?.split(";")[0];
    const safeFields = ["active","email","id","name","role"];
    const sample = { name:" Campus Reader ", email:" Reader@Example.Invalid ", password:randomBytes(20).toString("hex") };

    await t.test("register normalizes fields, forces customer and rejects a duplicate", async () => {
        const res = await send("POST","register",{body:sample});
        assert.equal(res.status,201);
        const user = await res.json();
        assert.deepEqual(Object.keys(user).sort(),safeFields);
        assert.equal(user.role,"customer");
        assert.equal(user.name,"Campus Reader");
        assert.equal(user.email,"reader@example.invalid");
        assert.equal((await send("POST","register",{body:sample})).status,409);
        const signedIn = await send("POST","login",{body:{email:user.email,password:sample.password}});
        assert.equal(signedIn.status,200);
    });
    await t.test("registration rejects privilege fields and invalid or over-limit values", async () => {
        for (const delta of [{role:"staff"},{role:"owner"},{active:true},{name:" "},{name:"n".repeat(101)},
            {email:"no-domain"},{email:"a".repeat(250)+"@x.test"},{password:"a".repeat(7)},
            {password:"界".repeat(25)}]) {
            assert.equal((await send("POST","register",{body:{...sample,...delta}})).status,400);
        }
        const boundary = {...sample,name:"n".repeat(100),email:"edge@example.invalid",password:"界".repeat(24)};
        assert.equal((await send("POST","register",{body:boundary})).status,201);
    });
    await t.test("each seeded role gets only the approved fields and a usable private session", async () => {
        for (const role of roles) {
            const res = await login(role);
            assert.equal(res.status,200);
            const setCookie = res.headers.get("set-cookie");
            assert.ok(setCookie.includes("HttpOnly") && setCookie.includes("SameSite=Lax"));
            const user = await res.json();
            assert.deepEqual(Object.keys(user).sort(),safeFields);
            assert.equal(user.role,role);
            const me = await send("GET","me",{cookie:cookieOf(res)});
            assert.equal(me.status,200);
            assert.deepEqual(await me.json(),user);
            const access = await send("GET","owner-fixture",{cookie:cookieOf(res)});
            assert.equal(access.status,role === "owner" ? 204 : 403);
        }
    });
    await t.test("unknown, incorrect, disabled and anonymous callers cannot authenticate", async () => {
        const wrong = randomBytes(24).toString("hex");
        for (const email of ["staff01@example.invalid","absent@example.invalid"]) {
            assert.equal((await send("POST","login",{body:{email,password:wrong}})).status,401);
        }
        assert.equal((await send("GET","me")).status,401);
        assert.equal((await send("POST","logout")).status,401);
        const cookie = cookieOf(await login("staff"));
        sql.prepare("UPDATE users SET active=0 WHERE email=?").run("staff01@example.invalid");
        assert.equal((await login("staff")).status,401);
        assert.equal((await send("GET","me",{cookie})).status,401);
    });
    await t.test("login rotates the session and logout destroys the new session", async () => {
        const oldCookie = cookieOf(await login("customer"));
        const refreshed = await login("customer",oldCookie);
        const newCookie = cookieOf(refreshed);
        assert.ok(newCookie && oldCookie && newCookie !== oldCookie);
        assert.equal((await send("GET","me",{cookie:oldCookie})).status,401);
        assert.equal((await send("GET","me",{cookie:newCookie})).status,200);
        assert.equal((await send("POST","logout",{cookie:newCookie})).status,204);
        assert.equal((await send("GET","me",{cookie:newCookie})).status,401);
    });
    await t.test("server-side expiry rejects a previously working cookie", async () => {
        const cookie = cookieOf(await login("customer"));
        assert.equal((await send("GET","me",{cookie})).status,200);
        sql.prepare("UPDATE sessions SET expires_at=? WHERE user_id=(SELECT id FROM users WHERE email=?)")
            .run(new Date(0).toISOString(),"customer01@example.invalid");
        assert.equal((await send("GET","me",{cookie})).status,401);
    });
    await t.test("origin is mandatory on register, login and logout", async () => {
        const cookie = cookieOf(await login("customer"));
        for (const sender of [null,"https://other.example.invalid"]) {
            for (const action of ["register","login","logout"]) {
                assert.equal((await send("POST",action,{sender,cookie,body:sample})).status,403);
            }
        }
        assert.equal((await send("GET","me",{cookie})).status,200);
    });
});
