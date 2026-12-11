import {randomBytes} from "node:crypto";

export function check(ok,code,message) {
    if (!ok) throw Object.assign(new Error(message),{code,publicMessage:message});
}
export function dayBounds(date) {
    check(typeof date==="string" && /^\d{4}-\d{2}-\d{2}$/.test(date),"INVALID","Use YYYY-MM-DD.");
    const midnight=Date.parse(date+"T00:00:00Z");
    check(Number.isFinite(midnight) && new Date(midnight).toISOString().startsWith(date+"T"),"INVALID","Invalid calendar date.");
    return [midnight-8*3600000,midnight+16*3600000].map(ms=>new Date(ms).toISOString());
}
const paid="JOIN payments p ON p.order_id=o.id AND p.status='paid' AND p.paid_at=o.paid_at";
const fields="id,name,email,role,active";
const actions={
    queue(db) {
        return db.prepare(`SELECT o.id,o.filename,o.paper_size AS paperSize,o.color_mode AS colorMode,o.pages,o.copies,
          coalesce(s.total_pages,o.pages) AS totalPages,s.page_range AS pageRange,
          o.binding_type AS bindingType,o.status,o.paid_at AS paidAt,p.source,p.amount_centavos AS amountCentavos,
          EXISTS(SELECT 1 FROM order_documents d WHERE d.order_id=o.id) AS hasDocument
          FROM job_orders o ${paid} LEFT JOIN order_page_selections s ON s.order_id=o.id
          WHERE o.status IN ('queued','printing','ready') ORDER BY o.paid_at,o.id`).all()
            .map(row => ({...row, hasDocument:Boolean(row.hasDocument)}));
    },
    advanceOrder(db,{orderId,status}) {
        check(["printing","ready"].includes(status),"CONFLICT","Choose the next printing stage.");
        const previous=status==="printing"?"queued":"printing";
        const code=status==="ready"?randomBytes(16).toString("hex"):null;
        const now=new Date().toISOString();
        check(db.prepare(`UPDATE job_orders SET status=?,claim_code=?,updated_at=? WHERE id=? AND status=?
          AND id IN (SELECT o.id FROM job_orders o ${paid})`).run(status,code,now,orderId,previous).changes,"CONFLICT","Refresh the queue.");
        return {id:orderId,status};
    },
    customerClaim(db,{orderId,actorId}) {
        const row=db.prepare(`SELECT o.status,o.claim_code AS code FROM job_orders o WHERE o.id=? AND o.customer_id=?`).get(orderId,actorId);
        check(row,"MISSING","Order not found.");
        check(row.status==="ready" && row.code && db.prepare(`SELECT 1 FROM job_orders o ${paid} WHERE o.id=?`).get(orderId),
            "CONFLICT","Claim is unavailable.");
        return {code:row.code};
    },
    consumeClaim(db,{orderId,code}) {
        check(typeof code==="string" && /^[0-9a-f]{32}$/.test(code),"INVALID","Enter the 32-character code.");
        const now=new Date().toISOString();
        check(db.prepare(`UPDATE job_orders SET status='completed',claim_code=NULL,claimed_at=?,updated_at=?
            WHERE id=? AND status='ready' AND claimed_at IS NULL AND claim_code=?
            AND id IN (SELECT o.id FROM job_orders o ${paid})`).run(now,now,orderId,code).changes,"CONFLICT","Invalid or used claim.");
        db.prepare("DELETE FROM order_documents WHERE order_id=?").run(orderId);
        return {id:orderId,status:"completed"};
    },
    salesForDay(db,{date}) {
        const rows=db.prepare(`SELECT order_id AS orderId,source,amount_centavos AS amountCentavos,paid_at AS paidAt FROM payments
            WHERE status='paid' AND paid_at>=? AND paid_at<? ORDER BY paid_at,order_id`).all(...dayBounds(date));
        const total={date,rows,count:rows.length,totalCentavos:0,seed:{count:0,totalCentavos:0},provider:{count:0,totalCentavos:0}};
        for(const row of rows) {
            total[row.source].count++;
            total[row.source].totalCentavos+=row.amountCentavos;
            total.totalCentavos+=row.amountCentavos;
            check(Number.isSafeInteger(total.totalCentavos),"CONFLICT","Sales exceed safe integer range.");
        }
        return total;
    },
    listStaff(db) {return db.prepare("SELECT "+fields+" FROM users WHERE role='staff' ORDER BY id").all();},
    createStaff(db,{name,email,passwordHash}) {
        check(!db.prepare("SELECT id FROM users WHERE email=?").get(email),"CONFLICT","Email unavailable.");
        const id=db.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES(?,?,?,'staff',?)")
            .run(name,email,passwordHash,new Date().toISOString()).lastInsertRowid;
        return db.prepare("SELECT "+fields+" FROM users WHERE id=?").get(id);
    },
    deactivateStaff(db,{id}) {
        check(db.prepare("UPDATE users SET active=0 WHERE role='staff' AND id=?").run(id).changes,"MISSING","Staff account not found.");
        db.prepare("DELETE FROM sessions WHERE user_id=?").run(id);
        return db.prepare("SELECT "+fields+" FROM users WHERE id=?").get(id);
    }
};
export const isOperationsAction=name=>Object.hasOwn(actions,name);
export function runOperations(db,name,args) {
    check(isOperationsAction(name),"INVALID","Unknown operation.");
    db.exec("BEGIN IMMEDIATE");
    try {
        const user=db.prepare("SELECT role FROM users WHERE id=? AND active=1").get(args.actorId ?? null);
        check(user,"UNAUTHORIZED","Please sign in.");
        const roles=name==="customerClaim"?["customer"]:["queue","advanceOrder","consumeClaim"].includes(name)?["staff","owner"]:["owner"];
        check(roles.includes(user.role),"FORBIDDEN","Access denied.");
        const value=actions[name](db,args);
        db.exec("COMMIT");
        return value;
    } catch(error) {db.exec("ROLLBACK");throw error;}
}
