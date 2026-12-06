export function fieldIssue(kind, fields) {
    if (!fields || typeof fields !== "object") {
        return { field: "email", message: "Please enter valid account details." };
    }

    if (kind === "register") {
        const name = typeof fields.name === "string" ? fields.name.trim() : "";

        if (!name) {
            return { field: "name", message: "Please enter your name." };
        }

        if (Array.from(name).length > 100) {
            return { field: "name", message: "Name must not exceed 100 characters." };
        }
    }

    const email = typeof fields.email === "string"
        ? fields.email.trim().toLowerCase()
        : "";

    if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        return { field: "email", message: "Please enter a valid email address." };
    }

    const password = typeof fields.password === "string"
        ? fields.password
        : "";

    if (
        Array.from(password).length < 8 ||
        new TextEncoder().encode(password).length > 72
    ) {
        return {
            field: "password",
            message: "Password must be at least 8 characters and no more than 72 UTF-8 bytes."
        };
    }

    return null;
}

export function roleNote(role) {
    const notes = {
        customer: "You can manage your account details and check your customer activities here.",
        staff: "Staff access is provided for authorized print shop operations. Some modules may still be under development.",
        owner: "Owner access is provided for authorized management tasks. Some modules may still be under development."
    };

    return notes[role] ?? "Your account details are available here.";
}
