import { mkdir } from "node:fs/promises";
import path from "node:path";
import { isFeatureOperation } from "./feature-operations.js";
import { Worker } from "node:worker_threads";
import { isOperationsAction, runOperations } from "../operations/store.js";
import { authOperations } from "./auth-operations.js";

export function loadEnvironment() {
    try {
        process.loadEnvFile(".env");
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
}

function databaseError(code, message) {
    return Object.assign(new Error(message), { code, publicMessage: message });
}

export async function openDatabase({ dbPath = process.env.DB_PATH || "data/printbyte.sqlite",
    timeoutMs = 90000 } = {}) {
    if (typeof dbPath !== "string" || dbPath.trim() === "") {
        throw new TypeError("A database path is required.");
    }
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
        throw new RangeError("Invalid database request timeout.");
    }
    if (dbPath !== ":memory:") await mkdir(path.dirname(path.resolve(dbPath)), { recursive: true });
    const worker = new Worker(new URL("./worker.js", import.meta.url), { workerData: { dbPath }, execArgv: [] });
    const ready = Promise.withResolvers();
    const exited = Promise.withResolvers();
    const pending = new Map();
    let nextId = 0;
    let failure;
    let closing;

    function fail(error) {
        failure ??= error;
        ready.reject(failure);
        for (const request of pending.values()) {
            clearTimeout(request.timer);
            request.reject(failure);
        }
        pending.clear();
    }

    worker.on("message", (message) => {
        if (message.ready) return ready.resolve();
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.error) request.reject(databaseError(message.error.code, message.error.message));
        else request.resolve(message.result);
    });
    worker.on("error", () => fail(databaseError("WORKER_FAILED", "Database worker failed to start or run.")));
    worker.on("exit", () => {
        fail(databaseError("WORKER_CLOSED", "Database worker is closed."));
        exited.resolve();
    });

    function send(operation, input) {
        const id = ++nextId;
        const request = Promise.withResolvers();
        request.timer = setTimeout(() => {
            fail(databaseError("WORKER_TIMEOUT", "Database request timed out. Check the stored outcome before retrying."));
            void worker.terminate();
        }, timeoutMs);
        pending.set(id, request);
        worker.postMessage({ id, operation, input });
        return request.promise;
    }

    const startupTimer = setTimeout(() => {
        fail(databaseError("WORKER_TIMEOUT", "Database worker startup timed out."));
        void worker.terminate();
    }, 90000);
    try {
        await ready.promise;
    } finally {
        clearTimeout(startupTimer);
    }
    return {
        async execute(operation, input) {
            if (failure) throw failure;
            if (closing) throw databaseError("WORKER_CLOSED", "Database worker is closing.");
            if (operation !== "initialize" &&
                operation !== "counts" &&
                !isOperationsAction(operation) &&
                !Object.hasOwn(authOperations, operation) &&
                !isFeatureOperation(operation)) {
                throw databaseError("UNKNOWN_OPERATION", "Unknown database operation.");
            }
            return send(operation, input);
        },
        close() {
            closing ??= (async () => {
                try {
                    if (!failure) await send("close");
                } catch (error) {
                    await worker.terminate();
                    throw error;
                } finally {
                    await exited.promise;
                }
            })();
            return closing;
        }
    };
}

export function initializeDatabase(db) {
    return db.execute("initialize");
}
