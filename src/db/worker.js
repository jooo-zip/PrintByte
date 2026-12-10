import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { insertSamples } from "./seed.js";
import { isOperationsAction, runOperations } from "../operations/store.js";
import { authOperations } from "./auth-operations.js";
import { executeFeature, isFeatureOperation } from "./feature-operations.js";

const schemaV1 = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
const addDocuments = await readFile(new URL("./order-documents.sql", import.meta.url), "utf8");
const schemaV2 = schemaV1 + "\n" + addDocuments;
const addPageSelections = await readFile(new URL("./order-page-selections.sql", import.meta.url), "utf8");
export const schema = schemaV2 + "\n" + addPageSelections;

function condition(code, message) {
    return Object.assign(new Error(message), { code, publicMessage: message });
}

function counts(connection) {
    const roles = connection.prepare("SELECT role, count(*) AS n FROM users GROUP BY role").all();
    const tables = connection.prepare(`
        SELECT (SELECT count(*) FROM pricing_rates) AS rates,
               (SELECT count(*) FROM job_orders) AS orders,
               (SELECT count(*) FROM payments) AS payments,
               (SELECT count(*) FROM payments WHERE source='seed') AS simulatedPayments,
               (SELECT count(*) FROM sessions) AS sessions`).get();
    const totals = { customers: 0, staff: 0, owners: 0, ...tables };
    const keys = { customer: "customers", staff: "staff", owner: "owners" };
    for (const { role, n } of roles) totals[keys[role]] = n;
    return totals;
}

export function initializeConnection(connection) {
    connection.exec("BEGIN IMMEDIATE");
    try {
        const version = connection.prepare("PRAGMA user_version").get().user_version;
        const objects = connection.prepare(`
            SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL
            AND name NOT GLOB 'sqlite_*' ORDER BY rowid`).all();
        let seedStatus = "skipped";
        if (version === 0 && objects.length === 0 && !connection.prepare("PRAGMA application_id").get().application_id) {
            connection.exec(schema);
            insertSamples(connection);
            connection.exec("PRAGMA user_version = 3");
            seedStatus = "inserted";
        } else {
            // Upgrade only known schemas. Historical page counts and document bytes stay intact.
            const normalize = (sql) => sql.trim().replace(/\r\n/g, "\n").replace(/;$/, "");
            const definition = [schemaV1,schemaV2,schema][version - 1];
            if (!definition) throw condition("INCOMPATIBLE_SCHEMA", "Unrecognized database version.");
            const expected = new Set(definition.split(/;\s*(?=CREATE )/).map(normalize));
            if (objects.length !== expected.size || objects.some(({ sql }) => !expected.has(normalize(sql)))) {
                throw condition("INCOMPATIBLE_SCHEMA", "Unrecognized or incomplete database schema (version " + version + ", " + objects.length + " objects).");
            }
            if (version === 1) connection.exec(addDocuments);
            if (version < 3) {
                connection.exec(addPageSelections);
                connection.exec("PRAGMA user_version = 3");
            }
        }
        const actual = counts(connection);
        if (actual.rates !== 9 || actual.customers < 20 || actual.staff < 20 || actual.owners < 20 ||
            actual.simulatedPayments < 30) {
            throw condition("PARTIAL_DATA", "Incomplete foundation data. Observed counts " + JSON.stringify(actual));
        }
        connection.exec("COMMIT");
        return { schemaVersion: 3, seedStatus, counts: actual };
    } catch (error) {
        connection.exec("ROLLBACK");
        throw error;
    }
}

function serveWorker(connection) {
    parentPort.on("message", ({ id, operation, input }) => {
        try {
            let result;
            switch (operation) {
                case "initialize": result = initializeConnection(connection); break;
                case "counts": result = counts(connection); break;
                case "close": connection.close(); break;
                default:
                    if (Object.hasOwn(authOperations, operation)) {
                        result = authOperations[operation](connection, input);
                    } else if (isFeatureOperation(operation)) {
                        result = executeFeature(connection, operation, input);
                    } else if (isOperationsAction(operation)) {
                        result = runOperations(connection, operation, input);
                    } else {
                        throw condition("UNKNOWN_OPERATION", "Unknown database operation.");
                    }
            }
            parentPort.postMessage({ id, result });
            if (operation === "close") parentPort.close();
        } catch (error) {
            parentPort.postMessage({ id, error: {
                code: error.code ?? "DATABASE_ERROR",
                message: error.publicMessage ?? "Database operation failed."
            } });
        }
    });
    parentPort.postMessage({ ready: true });
}

if (!isMainThread && parentPort && workerData?.dbPath) {
    const connection = new DatabaseSync(workerData.dbPath, { timeout: 30000 });
    connection.exec("PRAGMA foreign_keys = ON");
    serveWorker(connection);
}
