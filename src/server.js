import { once } from "node:events";
import { createApp } from "./app.js";
import { paymentService } from "./services/payments.js";
import { paymentSessions } from "./services/xendit.js";
import { initializeDatabase, loadEnvironment, openDatabase } from "./db/database.js";

export function configuredPayments(db, env, transport=fetch) {
    const min=Number(env.XENDIT_GCASH_MIN_CENTAVOS);
    const max=Number(env.XENDIT_GCASH_MAX_CENTAVOS);
    if (!Number.isSafeInteger(min) || min<1 || !Number.isSafeInteger(max) || max<min ||
        !/^xnd_development_\S+$/.test(env.XENDIT_SECRET_KEY) || !env.XENDIT_WEBHOOK_TOKEN?.trim() ||
        !env.XENDIT_BUSINESS_ID?.trim() || env.XENDIT_BUSINESS_ID.trim()!==env.XENDIT_BUSINESS_ID) {
        return paymentService({db});
    }
    const provider=paymentSessions({transport,testKey:env.XENDIT_SECRET_KEY,merchantId:env.XENDIT_BUSINESS_ID});
    return paymentService({db,provider,limits:{min,max},webhookToken:env.XENDIT_WEBHOOK_TOKEN});
}

export async function startServer() {
    loadEnvironment();
    if (process.env.NODE_ENV === "production" && Buffer.byteLength(process.env.SESSION_SECRET ?? "") < 32) {
        throw new Error("Production requires a random SESSION_SECRET of at least 32 bytes.");
    }
    const db = await openDatabase();
    let server;
    try {
        const { seedStatus } = await initializeDatabase(db);
        const app = createApp({
            db, secret: process.env.SESSION_SECRET, secure: process.env.NODE_ENV === "production",
            trustProxy: process.env.NODE_ENV === "production" && process.env.RENDER === "true",
            payments: configuredPayments(db,process.env),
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
