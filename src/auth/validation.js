export function authInput(body, registration) {
    const allowed = registration ? ["name","email","password"] : ["email","password"];
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some(key => !allowed.includes(key)) ||
        allowed.some(key => typeof body[key] !== "string")) return null;

    const email = body.email.trim().toLowerCase();
    const password = body.password;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    if (Array.from(password).length < 8 || Buffer.byteLength(password) > 72) return null;
    if (!registration) return { email, password };
    const name = body.name.trim();
    if (!name || Array.from(name).length > 100) return null;
    return { name, email, password };
}
