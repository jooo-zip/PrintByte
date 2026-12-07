import { once } from "node:events";
import { createAuthRouter } from "./routes/auth.js";
import { initializeDatabase, loadEnvironment, openDatabase } from "./db/database.js";

export async function startServer() {
    loadEnvironment();
    if (process.env.NODE_ENV === "production" && Buffer.byteLength(process.env.SESSION_SECRET ?? "") < 32) {
        throw new Error("Production requires a random SESSION_SECRET of at least 32 bytes.");
    }
    const { default: app } = await import("./app.js");
    const db = await openDatabase();
    let server;
    try {
        const { seedStatus } = await initializeDatabase(db);
        app.locals.db = db;
        app.locals.authRouter = createAuthRouter({
            db, secret: process.env.SESSION_SECRET, secure: process.env.NODE_ENV === "production",
            appUrl: process.env.APP_URL || "http://localhost:" + (process.env.PORT || 3000)
        });
        server = app.listen(Number(process.env.PORT || 3000), "0.0.0.0");
        await once(server, "listening");
        console.log("PrintByte listening on port", server.address().port, "| demo seed:", seedStatus);
    } catch (error) {
        await db.close();
        throw error;
    }
    let closing;
    function close() {
        closing ??= (async () => {
            try {
                await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
            } finally {
                await db.close();
            }
        })();
        return closing;
    }
    return { server, close };
}

if (import.meta.main) {
    try {
        const { close } = await startServer();
        const shutdown = () => close().catch(() => {
            console.error("PrintByte shutdown failed.");
            process.exitCode = 1;
        });
        process.once("SIGINT", shutdown);
        process.once("SIGTERM", shutdown);
    } catch (error) {
        console.error("PrintByte startup failed.", error.publicMessage ?? "Check local configuration and port availability.");
        process.exitCode = 1;
    }
}
