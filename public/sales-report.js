const manila = {timeZone: "Asia/Manila"};
const isoDay = new Intl.DateTimeFormat("en-CA", {...manila, dateStyle: "short"});
const dateFormat = new Intl.DateTimeFormat("en-PH", {...manila, dateStyle: "medium"});
const timeFormat = new Intl.DateTimeFormat("en-PH", {...manila, timeStyle: "medium"});
const currency = new Intl.NumberFormat("en-PH", {style: "currency", currency: "PHP"});
const money = centavos => currency.format(centavos / 100);

export function setupSalesReport(el, api, sourceLabels) {
    const date = el("date");
    const status = el("sales-status");
    const button = el("report");
    const sales = el("sales");
    const download = el("xlsx");
    let revision = 0;

    function clear() {
        sales.hidden = true;
        download.hidden = true;
        download.removeAttribute("href");
    }

    date.value = isoDay.format(new Date());
    date.oninput = () => {
        revision++;
        clear();
        button.disabled = false;
        status.textContent = "";
    };
    el("sales-form").onsubmit = async event => {
        event.preventDefault();
        const request = ++revision;
        const selected = date.value;
        const query = "?date=" + encodeURIComponent(selected);
        clear();
        button.disabled = true;
        status.textContent = "Loading sales…";
        try {
            const report = await api("reports/sales" + query);
            if (request !== revision) return;
            const summary = el("sales-summary");
            summary.replaceChildren();
            for (const [label, value, detail] of [
                ["Total recorded sales", money(report.totalCentavos)],
                ["Total paid transactions", report.count],
                [sourceLabels.seed, money(report.seed.totalCentavos), report.seed.count],
                [sourceLabels.provider, money(report.provider.totalCentavos), report.provider.count]
            ]) {
                const card = document.createElement("div");
                const amount = document.createElement("strong");
                amount.textContent = value;
                card.append(label, amount);
                if (detail !== undefined) card.append(`${detail} paid ${detail === 1 ? "transaction" : "transactions"}`);
                summary.append(card);
            }
            const rows = el("sales-rows");
            rows.replaceChildren();
            for (const row of report.rows) {
                const paidAt = new Date(row.paidAt);
                const tr = rows.insertRow();
                for (const value of [row.orderId, dateFormat.format(paidAt), timeFormat.format(paidAt),
                    sourceLabels[row.source], money(row.amountCentavos)]) tr.insertCell().textContent = value;
            }
            el("sales-total").textContent = money(report.totalCentavos);
            el("sales-details").hidden = !report.rows.length;
            sales.hidden = false;
            status.textContent = report.rows.length ? `Showing sales for ${report.date}.` : `No paid transactions for ${report.date}.`;
            download.href = "/api/reports/sales.xlsx?date=" + encodeURIComponent(report.date);
            download.hidden = false;
        } catch (error) {
            if (request === revision) status.textContent = error.message;
        } finally {
            if (request === revision) button.disabled = false;
        }
    };
}
