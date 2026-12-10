import { filterQueue } from "./queue-filter.js";
import { isValidClaimCode } from "./claim-validation.js";
import { createClaimScanner } from "./claim-scanner.js";
const scanner = createClaimScanner();
window.addEventListener("pagehide", () => scanner.stop());
document.addEventListener("visibilitychange", () => { if (document.hidden) scanner.stop(); });
const el = id => document.getElementById(id);
async function api(path, method = "GET", body) {
    const res = await fetch("/api/" + path, { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    const data = await res.json(); if (!res.ok) throw Error(data.error || "Request failed."); return data;
}
let busy = false;
async function work(fn) {
    if (busy) return; busy = true; el("message").textContent = "Loading…";
    try { await fn(); el("message").textContent = "Updated."; } catch (e) { el("message").textContent = e.message; } finally { busy = false; }
}
function card(parent, text) {
    const node = document.createElement("article"); node.className = "record"; node.textContent = text; parent.append(node); return node;
}
const sourceLabels = { seed: "Seeded demonstration", provider: "Xendit Test Mode" };
const money = centavos => new Intl.NumberFormat("en-PH", {style:"currency", currency:"PHP"}).format(centavos / 100);
const colorLabel = mode => mode === "bw" ? "Black and white" : "Color";
function button(parent, label, fn) {
    const b = document.createElement("button"); b.textContent = label; b.onclick = () => work(fn); parent.append(b);
}
async function queue() {
    scanner.stop();
    const rows = await api("queue"), panel = el("queue");
    scanner.stop(); // A scan may have started while the refresh was pending.
    panel.replaceChildren();
    // DANICA TASK: filter rows without changing FIFO order.
    const filteredRows = filterQueue(rows, el("stage").value);
    if (!filteredRows.length) card(panel, "Queue is empty.");
    for (const row of filteredRows) {
        const c = card(panel, "");
        const heading = document.createElement("div");
        heading.className = "heading-row";
        const title = document.createElement("h3");
        title.textContent = row.filename;
        const stage = document.createElement("span");
        stage.className = "badge"; stage.textContent = row.status;
        heading.append(title, stage);
        const specs = document.createElement("p");
        specs.textContent = [row.paperSize.toUpperCase(), colorLabel(row.colorMode), row.pages + " pages",
            row.copies + " copies", row.bindingType === "none" ? "Unbound" : row.bindingType + " binding"].join(" · ");
        if (!row.hasDocument) specs.append(" · No PDF on file.");
        const payment = document.createElement("p");
        payment.textContent = "Order " + row.id + " · " + sourceLabels[row.source] + " · Paid " +
            new Date(row.paidAt).toLocaleString("en-PH", {timeZone:"Asia/Manila"}) + " (Manila)";
        c.append(heading, specs, payment);
        if (row.hasDocument) {
            const link = document.createElement("a");
            link.href = "/api/orders/" + row.id + "/document";
            link.target = "_blank";
            link.rel = "noopener";
            link.textContent = "Open PDF (new tab)";
            c.append(link);
        }
        if (row.status === "ready") {
            const code = document.createElement("input");
            code.setAttribute("aria-label", "Claim code for Order " + row.id);
            code.placeholder = "Enter 32-character claim code";
            const label = document.createElement("label");
            label.textContent = "Claim code"; label.append(code); c.append(label);
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.textContent = "Scan QR";
            const video = document.createElement("video");
            video.hidden = true;
            video.playsInline = true;
            video.muted = true;
            video.setAttribute("aria-label", "Claim QR camera preview");
            const notice = document.createElement("span");
            notice.setAttribute("role", "status");
            const controls = { input: code, toggle, video, notice };
            toggle.onclick = () => scanner.scan(controls);
            c.append(toggle, video, notice);

            button(c, "Complete claim", async () => {
                if (!isValidClaimCode(code.value)) {
                    code.focus();
                    throw Error("Enter a valid 32-character lowercase hexadecimal claim code.");
                }
              try {
                    await api("orders/" + row.id + "/claim", "POST", {
                        code: code.value
                    });
                } catch (error) {
                    code.focus();
                    throw error;
                }

                code.value = "";
                await queue();
            });
        } else {
            const status = row.status === "queued" ? "printing" : "ready";
            button(c, "Mark " + status, async () => { await api("orders/" + row.id + "/status", "PATCH", { status }); await queue(); });
        }
    }
}
async function staff() {
    const rows = await api("users?role=staff"), panel = el("users"); panel.replaceChildren();
    if (!rows.length) card(panel, "No staff accounts.");
    for (const user of rows) {
        const c = card(panel, user.name + " · " + (user.active ? "active" : "inactive"));
        if (user.active) button(c, "Deactivate", async () => { if (confirm("Deactivate this staff account?")) { await api("users/" + user.id, "PATCH", { active: false }); await staff(); } });
    }
}
async function rates() {
    const panel = el("rates"); panel.replaceChildren();
    for (const rate of await api("pricing")) {
        const c = card(panel, "");
        const label = document.createElement("label");
        const rateName = rate.paperSize ? rate.paperSize.toUpperCase() + " · " + colorLabel(rate.colorMode)
            : (rate.bindingType === "none" ? "No binding" : rate.bindingType + " binding");
        label.textContent = rateName + " (centavos)";
        const input = document.createElement("input"); input.type = "number"; input.min = "0"; input.value = rate.amountCentavos;
        const equivalent = document.createElement("small");
        equivalent.textContent = money(rate.amountCentavos);
        input.oninput = () => { equivalent.textContent = input.value && input.checkValidity() ? money(input.valueAsNumber) : ""; };
        label.append(input, equivalent); c.append(label);
        button(c, "Save rate", async () => { if (!input.value || !input.checkValidity()) throw Error("Enter whole centavos."); await api("pricing/" + rate.id, "PUT", { amountCentavos: Number(input.value) }); await rates(); });
    }
}
el("refresh").onclick = () => work(queue); el("stage").onchange = () => work(queue);
el("staff").onsubmit = e => { e.preventDefault(); work(async () => { await api("users", "POST", Object.fromEntries(new FormData(e.target))); e.target.reset(); await staff(); }); };
el("report").onclick = () => work(async () => {
    const query = "?date=" + encodeURIComponent(el("date").value), r = await api("reports/sales" + query);
    const panel = el("sales"); panel.replaceChildren();
    for (const source of ["seed", "provider"]) card(panel, sourceLabels[source] + " · " + r[source].count + " payments · " + money(r[source].totalCentavos));
    card(panel, "Combined total including seeded sales · " + money(r.totalCentavos));
    for (const row of r.rows) card(panel, "Order " + row.orderId + " · " + sourceLabels[row.source] + " · " + money(row.amountCentavos) + " · " + row.paidAt);
    if (!r.rows.length) card(panel, "No paid transactions.");
    el("csv").href = "/api/reports/sales.csv" + query; el("csv").hidden = false;
});
el("date").onchange = () => { el("csv").hidden = true; el("sales").replaceChildren(); };
el("show").onclick = () => work(async () => {
    const path = "orders/" + encodeURIComponent(el("claimId").value); el("code").textContent = ""; el("qr").hidden = true;
    const { code } = await api(path + "/claim"); el("code").textContent = code;
    el("qr").onload = () => { el("qr").hidden = false; }; el("qr").onerror = () => { el("message").textContent = "QR unavailable. Present the text code."; };
    el("qr").src = "/api/" + path + "/qr";
});
work(async () => {
    const me = await api("auth/me"), role = (me.user ?? me).role;
    if (role === "customer") { el("page-heading").textContent = "Order collection"; el("myOrders").hidden = false; el("customer").hidden = false; return; }
    if (!["owner", "staff"].includes(role)) throw Error("Sign in to continue.");
    el("queuePanel").hidden = false; await queue();
    if (role === "owner") { el("page-heading").textContent = "Owner dashboard"; el("owner-nav").hidden = false; el("owner").hidden = false; await staff(); await rates(); }
});
