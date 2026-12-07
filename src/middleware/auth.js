export function sameOrigin(origin) {
    return (req, res, next) => {
        if (["GET", "HEAD", "OPTIONS"].includes(req.method) || req.get("origin") === origin) {
            return next();
        }
        res.status(403).json({ error: "This action requires the PrintByte origin." });
    };
}

export function requireUser(db) {
    return async (req, res, next) => {
        const id = req.session?.userId;
        const user = id ? await db.execute("getActiveUser", { userId: id }) : null;
        if (!user) return res.status(401).json({ error: "Please sign in." });
        req.user = user;
        next();
    };
}

// Mount after session middleware and requireUser on a protected route.
export function allowRoles(...roles) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ error: "Please sign in." });
        if (!roles.includes(req.user.role)) return res.status(403).json({ error: "Access denied." });
        next();
    };
}
