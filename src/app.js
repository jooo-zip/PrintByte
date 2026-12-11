/**
 * Project: PrintByte
 * Case Study: CS-14
 * Course: ELEC 3 - Node.js
 * Group: 9 - IV-BSIT B
 * File: app.js
 * Description: Express application configuration,
 * middleware, and initial API routes.
 */

import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {createAuthRouter,createSession} from "./routes/auth.js";
import {requireUser,sameOrigin,allowRoles} from "./middleware/auth.js";
import {authInput} from "./auth/validation.js";
import {ordersRouter} from "./routes/orders.js";
import {operationsRouter} from "./operations/routes.js";

export function createApp({db,appUrl,secret,secure=false,trustProxy=false,payments,qr}) {
    // Initialize the Express application
    const app = express();
    if (trustProxy) app.set("trust proxy", 1);

    // Resolve the current directory
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);

    // Third-party security middleware
    app.use(helmet());

    // Custom request logger middleware
    app.use((req, res, next) => {
        const dateTime = new Date().toLocaleString("en-PH", {
            timeZone: process.env.APP_TIMEZONE || "Asia/Manila"
        });

        res.once("finish", () => {
            const route = req.route?.path ?? "(unmatched or static)";
            console.log(`[${dateTime}] ${req.method} ${route} ${res.statusCode}`);
        });

        next();
    });

    // Built-in middleware for request data
    app.use(express.json());
    app.use(express.urlencoded({ extended: false }));

    // Serve frontend files from the public directory
    app.get("/vendor/zxing-browser.min.js", (_req, res) => {
        res.sendFile(fileURLToPath(import.meta.resolve("@zxing/browser/umd/zxing-browser.min.js")));
    });
app.use(express.static(path.join(__dirname, "../public")));

// System architecture documentation page
app.get("/architecture", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/architecture.html"));
});
    // Health check API
    app.get("/api/health", (req, res) => {
        res.status(200).json({
            success: true,
            system: "PrintByte",
            status: "healthy",
            timestamp: new Date().toISOString()
        });
    });

    const sharedSession = createSession({db,secret,secure});
    const identify = [sharedSession, requireUser(db)];
    const originGuard = sameOrigin(new URL(appUrl).origin);
    app.use("/api", (_req,res,next) => { res.set("Cache-Control","no-store"); next(); });
    app.use("/api/auth", createAuthRouter({db,appUrl,secure,sharedSession}));
    app.use("/api", ordersRouter({db,identify,sameOrigin:originGuard,payments}));
    app.use("/api", operationsRouter({db,identify,sameOrigin:originGuard,allowRoles,authInput,qr}));

    // Handle undefined routes
    app.use((req, res) => {
        res.status(404).json({
            error: "Route not found"
        });
    });

    // Centralized error-handling middleware
    app.use((err, req, res, next) => {
        console.error("Request processing failed.");

        if (res.headersSent) {
            return next(err);
        }

        const statusCode = err.status || 500;

        res.status(statusCode).json({
            error: statusCode >= 500
                ? "Internal server error"
                : "Invalid request"
        });
    });
    return app;
}
