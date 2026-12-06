import {requireValue} from "./pricing.js";
import {centavos} from "./xendit.js";
import {createHash,timingSafeEqual} from "node:crypto";

function matches(ok) { requireValue(ok,"CONFLICT","Provider evidence requires reconciliation."); }

const tokenDigest = value => createHash("sha256").update(value,"utf8").digest();

export function paymentService({db,provider,limits,webhookToken}) {
    const expectedToken = typeof webhookToken==="string" && webhookToken.trim() ? tokenDigest(webhookToken) : null;
    const run=(name,args)=>db.execute(name,args);
    function matchSession(s,p,id) {
        matches(s && typeof id==="string" && id.length && s.payment_session_id===id &&
            (!p.provider_ref || p.provider_ref===id) && s.reference_id===p.attempt_ref &&
            s.business_id===provider.merchantId && s.country==="PH" && s.currency==="PHP" &&
            s.mode==="PAYMENT_LINK" && s.session_type==="PAY" && centavos(s.amount)===p.amount_centavos);
    }
    async function reconcile(p,s) {
        matchSession(s,p,s.payment_session_id);
        let status,paidAt=null;
        if (s.status==="COMPLETED") {
            matches(typeof s.payment_id==="string" && s.payment_id.length);
            const pay=await provider.payment(s.payment_id);
            matches(pay.payment_id===s.payment_id && pay.business_id===provider.merchantId &&
                pay.status==="SUCCEEDED" && pay.channel_code==="GCASH" && pay.currency==="PHP" && centavos(pay.request_amount)===p.amount_centavos &&
                Array.isArray(pay.captures) && pay.captures.length);
            const captures=new Set();
            let total=0,latest=-Infinity;
            for (const c of pay.captures) {
                const amount=centavos(c.capture_amount), time=Date.parse(c.capture_timestamp);
                matches(c.capture_id && !captures.has(c.capture_id) && amount>0 && Number.isFinite(time));
                captures.add(c.capture_id);
                total+=amount;
                latest=Math.max(latest,time);
            }
            matches(total===p.amount_centavos);
            paidAt=new Date(latest).toISOString();
            status="paid";
        } else {
            matches(["EXPIRED","CANCELED"].includes(s.status) && !s.payment_id);
            status=s.status==="EXPIRED"?"failed":"cancelled";
        }
        await run("settlePayment",{ref:p.attempt_ref,sessionId:s.payment_session_id,amount:p.amount_centavos,status,paidAt});
    }
    return {
        async checkout(actorId,orderId) {
            requireValue(provider && limits,"UNAVAILABLE","Online checkout is disabled.");
            const {attempt:p,fresh}=await run("reservePayment",{actorId,orderId,...limits});
            const s=fresh?await provider.create(p):await provider.session(p.provider_ref);
            matchSession(s,p,fresh?s.payment_session_id:p.provider_ref);
            if (!fresh && ["EXPIRED","CANCELED"].includes(s.status)) {
                await reconcile(p,s);
                requireValue(false,"CONFLICT","Checkout ended. Refresh before starting another.");
            }
            matches(s.status==="ACTIVE");
            const url=URL.parse(s.payment_link_url);
            matches(url && url.protocol==="https:" && !url.username && !url.password && !url.port &&
                ["checkout-staging.xendit.co","dev.xen.to"].includes(url.hostname));
            await run("recordSession",{ref:p.attempt_ref,sessionId:s.payment_session_id,url:url.href});
            return {code:fresh?201:200,body:{attemptRef:p.attempt_ref,status:"pending",checkoutUrl:url.href}};
        },
        async cancelCheckout(actorId,orderId,attemptRef) {
            requireValue(provider,"UNAVAILABLE","Online checkout is disabled.");
            const p=await run("pendingCheckout",{actorId,orderId,attemptRef});
            const current=await provider.session(p.provider_ref);
            matchSession(current,p,p.provider_ref);
            matches(current.status==="ACTIVE" && !current.payment_id);
            const cancelled=await provider.cancel(p.provider_ref);
            matchSession(cancelled,p,p.provider_ref);
            matches(cancelled.status==="CANCELED" && !cancelled.payment_id);
            await reconcile(p,cancelled);
            return {attemptRef,status:"cancelled"};
        },
        async webhook(headers,event) {
            requireValue(provider && expectedToken,"UNAVAILABLE","Inbound settlement is disabled.");
            // Node's headersDistinct retains each physical field, including duplicates.
            const values=headers?.["x-callback-token"];
            requireValue(Array.isArray(values) && values.length===1 && typeof values[0]==="string" &&
                !values[0].includes(",") && timingSafeEqual(tokenDigest(values[0]),expectedToken),
                "UNAUTHORIZED","Invalid notification credentials.");
            const expected={"payment_session.completed":"COMPLETED","payment_session.expired":"EXPIRED"};
            matches(event && Object.hasOwn(expected,event.event) && event.business_id===provider.merchantId);
            const data=event.data;
            matches(data && typeof data.reference_id==="string" && typeof data.payment_session_id==="string");
            const p=await run("lookupAttempt",{ref:data.reference_id});
            matchSession({...data,business_id:event.business_id},p,data.payment_session_id);
            matches(!data.business_id || data.business_id===provider.merchantId);
            const s=await provider.session(data.payment_session_id);
            matchSession(s,p,data.payment_session_id);
            matches(data.status===expected[event.event] && s.status===data.status &&
                (!data.payment_request_id || data.payment_request_id===s.payment_request_id) &&
                (!data.payment_id || data.payment_id===s.payment_id));
            await reconcile(p,s);
        }
    };
}
