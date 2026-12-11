import {check} from "./store.js";
const endpoint="https://api.qrserver.com/v1/create-qr-code/";
export function createQrCache() {
    const entries = new Map();
    function remove(code) {
        clearTimeout(entries.get(code)?.timer);
        entries.delete(code);
    }
    return {
        get(code) {
            const entry = entries.get(code);
            if (entry && Date.now() >= entry.expires) remove(code);
            else return entry?.image;
        },
        set(code, image) {
            remove(code);
            if (entries.size >= 16) remove(entries.keys().next().value);
            const timer = setTimeout(() => remove(code), 60_000);
            timer.unref();
            entries.set(code, { image, expires: Date.now() + 60_000, timer });
        },
        remove
    };
}

export async function qrImage(code,{transport=fetch,url=process.env.QR_API_URL || endpoint,timeout=Number(process.env.QR_API_TIMEOUT_MS || 3000)}={}) {
    check(/^[0-9a-f]{32}$/.test(code) && url===endpoint && Number.isInteger(timeout) && timeout>=1 && timeout<=30000,
        "UNAVAILABLE","QR unavailable. Use the text code.");
    const query=new URL(url);
    query.search=new URLSearchParams({data:code,size:"200x200",format:"png"});
    try {
        const res=await transport(query,{signal:AbortSignal.timeout(timeout),redirect:"error"});
        if(res.status!==200 || res.headers.get("content-type")?.split(";")[0]!=="image/png") throw Error();
        const chunks=[]; let size=0;
        for await (const chunk of res.body) {
            size+=chunk.length;
            if(size>65536) throw Error();
            chunks.push(chunk);
        }
        const image=Buffer.concat(chunks);
        if(!image.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) throw Error();
        return image;
    } catch {check(false,"UNAVAILABLE","QR unavailable. Use the text code.");}
}
