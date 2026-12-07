import { fieldIssue, roleNote } from "./account-rules.js";

const byId = id => document.getElementById(id);
const message = byId("message");

async function request(path, options = {}) {
    const response = await fetch("/api/auth/" + path, { credentials: "same-origin", ...options });
    const body = response.status === 204 ? null : await response.json();
    if (!response.ok) throw Object.assign(new Error(body?.error || "Request failed."), { status: response.status });
    return body;
}

function render(user) {
    byId("forms").hidden = Boolean(user);
    byId("dashboard").hidden = !user;
    byId("orders-link").hidden = user?.role !== "customer";
    byId("operations-link").textContent = {customer:"Collect an order",staff:"Printing queue",owner:"Queue and shop management"}[user?.role] ?? "";
    byId("identity").textContent = user ? "Signed in as " + user.name : "";
    byId("profile").textContent = user ? user.email + " · " + user.role : "";
    byId("role-note").textContent = user ? roleNote(user.role) : "";
    if (user) byId("welcome").focus();
}

for (const kind of ["register", "login"]) {
    const form = byId(kind);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(form));
        const issue = fieldIssue(kind, fields);
        if (issue) {
            message.textContent = issue.message;
            form.elements.namedItem(issue.field)?.focus();
            return;
        }
        const button = form.querySelector("button");
        button.disabled = true;
        message.textContent = "Please wait…";
        try {
            const user = await request(kind, { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(fields) });
            form.reset();
            if (kind === "register") {
                byId("login-email").value = user.email;
                byId("login-password").focus();
                message.textContent = "Account created. Sign in to continue.";
            } else {
                render(user);
                message.textContent = "Signed in.";
            }
        } catch (error) {
            message.textContent = error.status ? error.message : "Could not reach PrintByte. Try again.";
        } finally {
            button.disabled = false;
        }
    });
}

byId("logout").addEventListener("click", async () => {
    const button = byId("logout");
    button.disabled = true;
    message.textContent = "Signing out…";
    try {
        await request("logout", { method: "POST" });
        render(null);
        message.textContent = "Signed out.";
        byId("login-email").focus();
    } catch (error) {
        if (error.status === 401) render(null);
        message.textContent = error.status === 401 ? "Session expired. Please sign in." : "Sign-out could not be confirmed. Try again.";
    } finally {
        button.disabled = false;
    }
});

try {
    render(await request("me"));
    message.textContent = "";
} catch (error) {
    render(null);
    message.textContent = error.status === 401 ? "" : "Could not check your session. Try again.";
}
