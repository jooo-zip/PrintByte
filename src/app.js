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

// Initialize the Express application
const app = express();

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
app.use(express.static(path.join(__dirname, "../public")));

// Initial home route
app.get("/", (req, res) => {
    res.status(200).json({
        system: "PrintByte",
        description: "Print Shop Job Order and Pricing System",
        course: "ELEC 3 - Node.js",
        group: "Group 9",
        status: "Running"
    });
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

// The server configures this router after opening the worker.
app.use("/api/auth", (req, res, next) => req.app.locals.authRouter(req, res, next));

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

export default app;
