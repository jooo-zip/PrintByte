export function isValidClaimCode(code) {
    return typeof code === "string" &&
        code.length === 32 &&
        /^[0-9a-f]{32}$/.test(code);
}