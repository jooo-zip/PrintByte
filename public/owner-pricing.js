export function parsePesos(text) {
    if (typeof text !== "string" || !/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) {
        throw Error("Enter a nonnegative peso amount with up to two decimal places.");
    }
    const [pesos, fraction = ""] = text.split(".");
    const centavos = Number(pesos + fraction.padEnd(2, "0"));
    if (!Number.isSafeInteger(centavos)) throw Error("This rate is too large.");
    return centavos;
}

export function formatPesos(centavos) {
    const digits = String(centavos).padStart(3, "0");
    return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function savePesoRate(input, button, update) {
    button.disabled = true;
    input.readOnly = true;
    return Promise.resolve()
        .then(() => update({ amountCentavos: parsePesos(input.value) }))
        .then(rate => { input.value = formatPesos(rate.amountCentavos); })
        .catch(error => {
            input.focus();
            throw error; // The operations page displays the validation or request error.
        })
        .finally(() => {
            input.readOnly = false;
            button.disabled = false;
        });
}
