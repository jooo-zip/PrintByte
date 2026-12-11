import {randomUUID} from "node:crypto";
import {actor,visibleOrder} from "./order-operations.js";
import {requireValue,validInteger} from "../services/pricing.js";

export const paymentOperations = {
    pendingCheckout(db,{actorId,orderId,attemptRef}) {
        const order=visibleOrder(db,actor(db,actorId,"customer"),orderId);
        requireValue(order.status==="awaiting_payment","CONFLICT","Order is not awaiting payment.");
        const attempt=db.prepare(`SELECT * FROM payments WHERE order_id=? AND attempt_ref=? AND source='provider'
            AND status='pending' AND provider_ref IS NOT NULL`).get(orderId,attemptRef);
        requireValue(attempt,"CONFLICT","No matching pending checkout. Refresh payment status.");
        return attempt;
    },
    listPayments(db,{actorId,orderId}) {
        const user = actor(db,actorId);
        visibleOrder(db,user,orderId);
        const fields = user.role==="staff" ? "status,amount_centavos AS amountCentavos,source" :
            "attempt_ref AS attemptRef,status,amount_centavos AS amountCentavos,currency,source,paid_at AS paidAt";
        return db.prepare("SELECT "+fields+" FROM payments WHERE order_id=? ORDER BY id DESC").all(orderId);
    },
    reservePayment(db,{actorId,orderId,min,max}) {
        const order = visibleOrder(db,actor(db,actorId,"customer"),orderId);
        requireValue(order.status==="awaiting_payment","CONFLICT","Order is not payable.");
        const pending = db.prepare("SELECT * FROM payments WHERE order_id=? AND status IN ('pending','paid')").get(orderId);
        if (pending) {
            requireValue(pending.status==="pending" && pending.source==="provider" && pending.provider_ref,"CONFLICT","Confirmation pending. Refresh status.");
            return {attempt:pending,fresh:false};
        }
        requireValue(order.hasDocument,"CONFLICT","Attach a PDF before starting checkout.");
        requireValue(validInteger(min,1,Number.MAX_SAFE_INTEGER) && validInteger(max,min,Number.MAX_SAFE_INTEGER)
            && validInteger(order.totalCentavos,min,max),"INVALID","Amount cannot be collected online.");
        const ref=randomUUID(), now=new Date().toISOString();
        db.prepare(`INSERT INTO payments(order_id,attempt_ref,status,amount_centavos,currency,source,created_at,updated_at)
            VALUES(?,?,'pending',?,'PHP','provider',?,?)`).run(orderId,ref,order.totalCentavos,now,now);
        return {attempt:paymentOperations.lookupAttempt(db,{ref}),fresh:true};
    },
    lookupAttempt(db,{ref}) {
        const row=db.prepare("SELECT * FROM payments WHERE attempt_ref=? AND source='provider'").get(ref);
        requireValue(row,"MISSING","Unknown payment attempt.");
        return row;
    },
    recordSession(db,{ref,sessionId,url}) {
        requireValue(db.prepare(`UPDATE payments SET provider_ref=?,checkout_url=? WHERE attempt_ref=? AND source='provider'
            AND status='pending' AND (provider_ref IS NULL OR provider_ref=?)`).run(sessionId,url,ref,sessionId).changes,
            "CONFLICT","Payment changed. Refresh status.");
    },
    settlePayment(db,{ref,sessionId,status,paidAt,amount}) {
        const p=paymentOperations.lookupAttempt(db,{ref});
        requireValue((!p.provider_ref || p.provider_ref===sessionId) && p.amount_centavos===amount,"CONFLICT","Payment evidence conflicts.");
        if (p.status===status && p.provider_ref===sessionId && p.paid_at===paidAt) return;
        requireValue(p.status==="pending" && ["paid","failed","cancelled"].includes(status),"CONFLICT","Review conflicting payment.");
        const now=new Date().toISOString();
        db.prepare("UPDATE payments SET status=?,provider_ref=?,checkout_url=NULL,paid_at=?,updated_at=? WHERE id=?")
            .run(status,sessionId,paidAt,now,p.id);
        if (status==="paid") requireValue(db.prepare(`UPDATE job_orders SET status='queued',paid_at=?,updated_at=?
            WHERE id=? AND status='awaiting_payment' AND total_centavos=?`).run(paidAt,now,p.order_id,amount).changes,
            "CONFLICT","Order settlement conflict.");
    }
};
