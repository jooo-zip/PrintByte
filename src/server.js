/**
 * Project: PrintByte
 * Case Study: CS-14
 * Course: ELEC 3 - Node.js
 * Group: 9 - IV-BSIT B
 * File: server.js
 * Description: Main application entry point.
 */

import app from "./app.js";

// Load local environment configuration when available
try {
    process.loadEnvFile(".env");
} catch (error) {
    if (error.code !== "ENOENT") {
        throw error;
    }
}

// Read server configuration
const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";

const APP_URL =
    process.env.APP_URL || `http://localhost:${PORT}`;

// Start the Express server
const server = app.listen(PORT, HOST, () => {
    console.log("========================================");
    console.log("             PRINTBYTE");
    console.log("  Print Shop Job Order and Pricing System");
    console.log("========================================");
    console.log("Course: ELEC 3 - Node.js");
    console.log("Group: 9 - IV-BSIT B");
    console.log("Server Status: Running");
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`Server URL: ${APP_URL}`);
    console.log(`Health API: ${APP_URL}/api/health`);
    console.log("========================================");
});

// Handle server startup errors
server.on("error", (error) => {
    console.error("Server startup failed:", error.message);
    process.exit(1);
});