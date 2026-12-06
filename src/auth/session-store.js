import session from "express-session";

export class SQLiteSessionStore extends session.Store {
    constructor(db) {
        super();
        this.db = db;
    }
    get(sid, callback) {
        this.db.execute("getSession", { sid }).then(record => callback(null, record), callback);
    }
    set(sid, data, callback) {
        const record = { userId: data.userId, deadline: data.deadline, cookie: data.cookie.toJSON() };
        this.db.execute("setSession", { sid, record }).then(() => callback(null), callback);
    }
    destroy(sid, callback) {
        this.db.execute("destroySession", { sid }).then(() => callback(null), callback);
    }
    // Fixed lifetime. Express may touch a loaded session while completing a request.
    touch(sid, data, callback) {
        callback(null);
    }
}
