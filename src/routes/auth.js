import express from "express";
import session from "express-session";
import bcrypt from "bcryptjs";
import { SQLiteSessionStore } from "../auth/session-store.js";
import { authInput } from "../auth/validation.js";
import { sameOrigin, requireUser } from "../middleware/auth.js";

const cookieName = "printbyte.sid";
const lifetime = 60 * 60 * 1000;
const sessionAction = (req, method) => new Promise((resolve, reject) =>
    req.session[method](error => error ? reject(error) : resolve()));

export function createSession({db,secret,secure}) {
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Configure SESSION_SECRET.");
    return session({
        name: cookieName, secret, resave: false, saveUninitialized: false,
        store: new SQLiteSessionStore(db), cookie: { path: "/", httpOnly: true, sameSite: "lax", secure, maxAge: lifetime }
    });
}

export function createAuthRouter({ db, appUrl, secret, secure, sharedSession=createSession({db,secret,secure}) }) {
    const url = new URL(appUrl);
    if (!["http:", "https:"].includes(url.protocol) || (secure && url.protocol !== "https:")) {
        throw new Error("Check APP_URL and HTTPS configuration.");
    }
    const router = express.Router();
    const cookie = { path: "/", httpOnly: true, sameSite: "lax", secure };
    router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
    router.use(sameOrigin(url.origin));
    router.use(sharedSession);

    router.post("/register", async (req, res) => {
        const input = authInput(req.body, true);
        if (!input) return res.status(400).json({ error: "Check the registration fields." });
        const passwordHash = await bcrypt.hash(input.password, 10);
        const created = await db.execute("createCustomer", { email: input.email, name: input.name, passwordHash });
        if (!created) return res.status(409).json({ error: "Email already registered." });
        res.status(201).json(created);
    });

    router.post("/login", async (req, res) => {
        const input = authInput(req.body, false);
        if (!input) return res.status(400).json({ error: "Check the sign-in fields." });
        const account = await db.execute("findLogin", { email: input.email });
        if (!account?.active || !await bcrypt.compare(input.password, account.password_hash)) {
            return res.status(401).json({ error: "Sign-in failed." });
        }
        await sessionAction(req, "regenerate");
        req.session.userId = account.id;
        req.session.deadline = new Date(Date.now() + lifetime).toISOString();
        await sessionAction(req, "save");
        const { id, name, email, role, active } = account;
        res.json({ id, name, email, role, active });
    });

    router.get("/me", requireUser(db), (req, res) => res.json(req.user));
    router.post("/logout", requireUser(db), async (req, res) => {
        await sessionAction(req, "destroy");
        res.clearCookie(cookieName, cookie);
        res.sendStatus(204);
    });
    return router;
}
