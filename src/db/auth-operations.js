// Each function runs on the existing worker connection. Only plain data crosses the thread boundary.
const fields = "id, name, email, role, active";
function user(row) {
    return row ? { ...row, active: Boolean(row.active) } : null;
}

export const authOperations = {
    createCustomer(db, { name, email, passwordHash }) {
        const row = db.prepare(`INSERT INTO users(name,email,password_hash,role,created_at)
            VALUES(?,?,?,'customer',?) ON CONFLICT(email) DO NOTHING RETURNING ${fields}`)
            .get(name, email, passwordHash, new Date().toISOString());
        return user(row);
    },
    findLogin(db, { email }) {
        return user(db.prepare(`SELECT ${fields}, password_hash FROM users WHERE email=?`).get(email));
    },
    getActiveUser(db, { userId }) {
        return user(db.prepare(`SELECT ${fields} FROM users WHERE id=? AND active=1`).get(userId));
    },
    getSession(db, { sid }) {
        const now = new Date().toISOString();
        db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(now);
        const row = db.prepare(`SELECT s.data_json FROM sessions s JOIN users u ON u.id=s.user_id
            WHERE s.sid=? AND s.expires_at>? AND u.active=1`).get(sid, now);
        return row ? JSON.parse(row.data_json) : null;
    },
    setSession(db, { sid, record }) {
        // Only authenticated sessions are saved. The original deadline stays fixed across reads.
        const result = db.prepare(`INSERT INTO sessions(sid,user_id,data_json,expires_at)
            SELECT ?,id,?,? FROM users WHERE id=? AND active=1 AND ?>?
            ON CONFLICT(sid) DO UPDATE SET user_id=excluded.user_id,
                data_json=excluded.data_json, expires_at=excluded.expires_at`)
            .run(sid, JSON.stringify(record), record.deadline, record.userId,
                record.deadline, new Date().toISOString());
        if (!result.changes) throw new Error("Session unavailable");
    },
    destroySession(db, { sid }) {
        db.prepare("DELETE FROM sessions WHERE sid=?").run(sid);
    }
};
