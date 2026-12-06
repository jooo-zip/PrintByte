import {requireValue} from "./pricing.js";

// Transport is deliberately required. No application wiring enables external checkout.
export function paymentSessions({transport,testKey,merchantId,channel}) {
    requireValue(typeof transport==="function" && /^xnd_development_\S+$/.test(testKey) && merchantId && channel,
        "UNAVAILABLE","Verified test configuration required.");
    async function request(path,body,version) {
        const headers={Authorization:"Basic "+Buffer.from(testKey+":").toString("base64")};
        if (body) headers["Content-Type"]="application/json";
        if (version) headers["api-version"]="2024-11-11";
        try {
            const res=await transport("https://api.xendit.co"+path,{method:body?"POST":"GET",headers,
                body:body && JSON.stringify(body),signal:AbortSignal.timeout(8000),redirect:"error"});
            if (res.status!==(body?201:200)) throw new Error();
            const result = await res.json();
            if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error();
            return result;
        } catch {
            requireValue(false,"UNAVAILABLE","Provider outcome uncertain. Refresh payment status.");
        }
    }
    return {
        merchantId,
        create(p) {
            const amount=p.amount_centavos/100;
            requireValue(centavos(amount)===p.amount_centavos,"INVALID","Unrepresentable checkout amount.");
            return request("/sessions",{reference_id:p.attempt_ref,session_type:"PAY",mode:"PAYMENT_LINK",
                amount,currency:"PHP",country:"PH",capture_method:"AUTOMATIC",allow_save_payment_method:"DISABLED",
                allowed_payment_channels:[channel]});
        },
        session:id=>request("/sessions/"+encodeURIComponent(id)),
        payment:id=>request("/v3/payments/"+encodeURIComponent(id),undefined,true)
    };
}

export function centavos(value) {
    if (typeof value!=="number" || !/^\d+(\.\d{1,2})?$/.test(String(value))) return NaN;
    const [whole,fraction=""]=String(value).split(".");
    const result=Number(whole+fraction.padEnd(2,"0"));
    return Number.isSafeInteger(result)?result:NaN;
}
