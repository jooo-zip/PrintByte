"use strict";

// Sample prices in USD cents. Paper rates are per printed page.
const paperSizes = {
  A4: { dimensions: "210 × 297 mm", mono: 10, color: 35 },
  Letter: { dimensions: "8.5 × 11 in", mono: 10, color: 35 },
  Legal: { dimensions: "8.5 × 14 in", mono: 15, color: 45 }
};
const inkModes = { mono: "Black & white", color: "Full color" };
const bindings = {
  none: { label: "No binding", cents: 0 },
  staple: { label: "Stapled", cents: 25 },
  spiral: { label: "Spiral binding", cents: 200 }
};
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = cents => usd.format(cents / 100);
const byId = id => document.getElementById(id);
const form = byId("order");

function addChoice(container, group, value, label, detail, icon, selected) {
  const choice = document.createElement("label");
  choice.className = "choice";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = group;
  input.value = value;
  input.checked = selected;
  const symbol = document.createElement("span");
  symbol.className = icon;
  symbol.setAttribute("aria-hidden", "true");
  const caption = document.createElement("span");
  const title = document.createElement("b");
  title.textContent = label;
  caption.append(title);
  if (detail) {
    const small = document.createElement("small");
    small.textContent = detail;
    caption.append(small);
  }
  choice.append(input, symbol, caption);
  byId(container).append(choice);
}
for (const [size, paper] of Object.entries(paperSizes)) {
  addChoice("sizes", "paper", size, size, paper.dimensions, "page-icon", size === "A4");
}
for (const [mode, label] of Object.entries(inkModes)) {
  addChoice("colors", "ink", mode, label, "", "ink " + mode, mode === "mono");
}
for (const [key, binding] of Object.entries(bindings)) {
  const rate = binding.cents ? " · " + money(binding.cents) + " per copy" : "";
  byId("binding").add(new Option(binding.label + rate, key));
}

function setRows(id, rows) {
  byId(id).replaceChildren(...rows.flatMap(([label, value]) => {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    return [term, description];
  }));
}

function update() {
  const size = form.elements.paper.value;
  const ink = form.elements.ink.value;
  const binding = bindings[byId("binding").value];
  const pages = byId("pages");
  const copies = byId("copies");
  const valid = pages.validity.valid && copies.validity.valid;
  const rate = paperSizes[size][ink];
  const printedPages = pages.valueAsNumber * copies.valueAsNumber;
  const printing = printedPages * rate;
  const finishing = copies.valueAsNumber * binding.cents;
  const details = [
    ["Paper size", size],
    ["Print color", inkModes[ink]],
    ["Pages per copy", pages.validity.valid ? pages.valueAsNumber : "—"],
    ["Copies", copies.validity.valid ? copies.valueAsNumber : "—"],
    ["Binding", binding.label]
  ];
  const costs = [
    ["Printing (" + money(rate) + "/page)", valid ? money(printing) : "—"],
    ["Binding cost", valid ? money(finishing) : "—"]
  ];
  const total = valid ? money(printing + finishing) : "—";
  setRows("details", details);
  setRows("costs", costs);
  byId("total").textContent = total;
  byId("error").hidden = valid;
  byId("review").disabled = !valid;
  for (const button of form.querySelectorAll("[data-step]")) {
    const field = byId(button.dataset.field);
    button.disabled = button.dataset.step === "-1"
      ? field.valueAsNumber <= Number(field.min)
      : field.valueAsNumber >= Number(field.max);
  }
  return [...details, ...costs, ["Estimated total", total]];
}
form.addEventListener("input", update);
form.addEventListener("change", update);
form.addEventListener("click", event => {
  const button = event.target.closest("[data-step]");
  if (!button) return;
  const field = byId(button.dataset.field);
  if (button.dataset.step === "1") field.stepUp();
  else field.stepDown();
  update();
});
form.addEventListener("submit", event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  setRows("slip-lines", update());
  byId("slip").showModal();
});
byId("close").addEventListener("click", () => byId("slip").close());
byId("print").addEventListener("click", () => window.print());
update();
