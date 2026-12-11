import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import {createApp} from "../src/app.js";
import {configuredPayments} from "../src/server.js";
import {openDatabase,initializeDatabase} from "../src/db/database.js";
import {qrImage} from "../src/operations/qr.js";
import {orderForm} from "../test-support/order-form.js";
import {samplePdf} from "../src/db/sample-pdf.js";
import {printDetails} from "../public/page-selection.js";

test("incomplete Test Mode settings disable online payment before a reservation", async () => {
    const base={XENDIT_BUSINESS_ID:"fixture",XENDIT_WEBHOOK_TOKEN:randomUUID(),
        XENDIT_SECRET_KEY:"xnd_development_"+randomUUID(),XENDIT_GCASH_MIN_CENTAVOS:"1",XENDIT_GCASH_MAX_CENTAVOS:"20000"};
    for(const patch of [{XENDIT_GCASH_MIN_CENTAVOS:""},{XENDIT_GCASH_MAX_CENTAVOS:"0"},
        {XENDIT_SECRET_KEY:"invalid"},{XENDIT_WEBHOOK_TOKEN:""},{XENDIT_BUSINESS_ID:""}]){
        const payments=configuredPayments({}, {...base,...patch}, ()=>assert.fail("Unexpected network request"));
        await assert.rejects(payments.checkout(1,1),{code:"UNAVAILABLE"});
        await assert.rejects(payments.webhook({},{}),{code:"UNAVAILABLE"});
    }
});

test("production cookie is secure behind the configured HTTPS proxy",async t=>{
    const password=randomUUID();
    for(const role of ["CUSTOMER","STAFF","OWNER"]) process.env["DEMO_"+role+"_PASSWORD"]=role+password;
    const db=await openDatabase({dbPath:":memory:"});
    let server;
    t.after(async()=>{
        if(server) await new Promise(resolve=>server.close(resolve));
        await db.close();
    });
    await initializeDatabase(db);
    const origin="https://printbyte.example.invalid";
    const app=createApp({db,secure:true,trustProxy:true,secret:randomUUID(),appUrl:origin});
    server=app.listen(0,"127.0.0.1");
    await once(server,"listening");
    const url="http://127.0.0.1:"+server.address().port+"/api/auth/login";
    const login=forwarded=>fetch(url,{method:"POST",headers:{origin,"content-type":"application/json",
        "x-forwarded-proto":forwarded},body:JSON.stringify({email:"staff01@example.invalid",password:"STAFF"+password})});
    const tls=await login("https");
    assert.equal(tls.status,200);
    const cookie=tls.headers.get("set-cookie");
    for(const attribute of ["Secure","HttpOnly","SameSite=Lax"]) assert.ok(cookie?.includes(attribute));
    assert.equal((await login("http")).headers.get("set-cookie"),null);
});

test("custom-page PDF order from login through mocked settlement, staff collection, history and owner sales", async t=>{
    const password=randomUUID();
    for(const role of ["CUSTOMER","STAFF","OWNER"]) process.env["DEMO_"+role+"_PASSWORD"]=role+password;
    const db=await openDatabase({dbPath:":memory:"});
    let server;
    t.after(async()=>{
        if(server) await new Promise(resolve=>server.close(resolve));
        await db.close();
    });
    await initializeDatabase(db);
    const env={XENDIT_SECRET_KEY:"xnd_development_"+randomUUID(),XENDIT_BUSINESS_ID:"test-merchant",
        XENDIT_WEBHOOK_TOKEN:randomUUID(),XENDIT_GCASH_MIN_CENTAVOS:"1",XENDIT_GCASH_MAX_CENTAVOS:"20000"};
    let session, paidAt, creates=0;
    const payments=configuredPayments(db,env,async(url,options)=>{
        if(url==="https://api.xendit.co/sessions" && options.method==="POST"){
            creates++;
            const input=JSON.parse(options.body);
            assert.equal(input.amount,78);
            session={...input,business_id:env.XENDIT_BUSINESS_ID,payment_session_id:"ps-test",status:"ACTIVE",
                payment_link_url:"https://checkout-staging.xendit.co/test"};
            return Response.json(session,{status:201});
        }
        if(url==="https://api.xendit.co/sessions/ps-test") return Response.json(session);
        assert.equal(url,"https://api.xendit.co/v3/payments/py-test");
        return Response.json({payment_id:"py-test",channel_code:"GCASH",business_id:env.XENDIT_BUSINESS_ID,
            status:"SUCCEEDED",currency:"PHP",request_amount:78,
            captures:[{capture_id:"cap-test",capture_amount:78,capture_timestamp:paidAt}]});
    });
    const origin="http://localhost:3101";
    const png=Buffer.from("89504e470d0a1a0a","hex");
    let qrData, qrCalls=0;
    const qr=code=>qrImage(code,{transport:async url=>{
        if (++qrCalls===1) return new Response(null,{status:503});
        qrData=url.searchParams.get("data");return new Response(png,{headers:{"content-type":"image/png"}});
    }});
    const app=createApp({db,appUrl:origin,secret:randomUUID(),payments,qr});
    server=app.listen(0,"127.0.0.1");
    await once(server,"listening");
    const base="http://127.0.0.1:"+server.address().port+"/api/";
    async function request(cookie,method,path,body,headers={}) {
        const multipart=body instanceof FormData;
        return fetch(base+path,{method,headers:{origin,...(multipart?{}:{"content-type":"application/json"}),
            ...(cookie?{cookie}:{}),...headers},body:multipart?body:body && JSON.stringify(body)});
    }
    async function login(email,password){
        const res=await request(null,"POST","auth/login",{email,password});
        assert.equal(res.status,200);
        return res.headers.get("set-cookie").split(";")[0];
    }
    const email="new@example.invalid";
    assert.equal((await request(null,"POST","auth/register",{name:"Fictional student",email,password})).status,201);
    const customer=await login(email,password);
    const other=await login("customer01@example.invalid","CUSTOMER"+password);
    const staff=await login("staff01@example.invalid","STAFF"+password);
    const owner=await login("owner01@example.invalid","OWNER"+password);
    const spec={paperSize:"a4",colorMode:"bw",bindingType:"soft",totalPages:10,pageMode:"custom",pageRange:"1-3,5,8-10",copies:2};
    const uploaded=samplePdf(10);
    const order=orderForm(spec,new Blob([uploaded],{type:"application/pdf"}));
    assert.equal((await request(customer,"POST","orders",order,{origin:"https://foreign.invalid"})).status,403);
    assert.equal((await (await request(customer,"POST","pricing/quote",spec)).json()).totalCentavos,7800);
    const created=await request(customer,"POST","orders",order);
    assert.equal(created.status,201);
    const {id}=await created.json(), path="orders/"+id;
    const documentPath=path+"/document";
    assert.equal((await request(null,"GET",documentPath)).status,401);
    for(const denied of [other,staff,owner]) assert.equal((await request(denied,"GET",documentPath)).status,404);
    const pdf=await request(customer,"GET",documentPath);
    assert.equal(pdf.status,200);
    assert.equal(pdf.headers.get("content-type"),"application/pdf");
    assert.match(pdf.headers.get("cache-control"),/private, no-store/);
    assert.match(pdf.headers.get("content-disposition"),/^inline;.*Example\.pdf/);
    const bytes=Buffer.from(await pdf.arrayBuffer());
    assert.deepEqual(bytes,uploaded);
    assert.equal((await request(other,"GET",path)).status,404);
    assert.equal((await request(customer,"GET","queue")).status,403);
    assert.equal((await request(staff,"GET","users?role=staff")).status,403);
    assert.equal((await request(owner,"GET","users?role=staff")).status,200);
    assert.equal((await request(customer,"POST",path+"/payments")).status,201);
    paidAt=new Date().toISOString();
    Object.assign(session,{status:"COMPLETED",payment_id:"py-test"});
    const event={event:"payment_session.completed",business_id:env.XENDIT_BUSINESS_ID,data:session};
    const notify=token=>fetch(base+"payments/webhook",{method:"POST",headers:{"content-type":"application/json",
        "x-callback-token":token},body:JSON.stringify(event)});
    assert.equal((await notify("wrong")).status,401);
    assert.equal((await notify(env.XENDIT_WEBHOOK_TOKEN)).status,204);
    assert.equal((await notify(env.XENDIT_WEBHOOK_TOKEN)).status,204);
    assert.equal(creates,1);
    const queue=await (await request(staff,"GET","queue")).json();
    assert.equal(queue.filter(row=>row.id===id && row.paidAt===paidAt).length,1);
    const job=queue.find(row=>row.id===id);
    assert.equal(job.hasDocument,true);
    assert.match(printDetails(job),/Declared PDF pages: 10 · Custom pages: 1-3, 5, 8-10 · Pages to print per copy: 7/);
    for(const operator of [staff,owner]){
        const response=await request(operator,"GET",documentPath);
        assert.equal(response.status,200);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
    }
    assert.equal((await (await request(customer,"GET",path)).json()).status,"queued");
    for(const status of ["printing","ready"]) {
        assert.equal((await request(staff,"PATCH",path+"/status",{status})).status,200);
        for(const operator of [staff,owner])
            assert.equal((await request(operator,"GET",documentPath)).status,200);
        assert.equal((await (await request(customer,"GET",path)).json()).status,status);
    }
    assert.equal((await request(other,"GET",path+"/claim")).status,404);
    assert.equal((await request(staff,"GET",path+"/claim")).status,403);
    const {code}=await (await request(customer,"GET",path+"/claim")).json();
    assert.equal((await request(customer,"GET",path+"/qr")).status,503);
    const image=await request(customer,"GET",path+"/qr");
    assert.equal(image.headers.get("content-type"),"image/png");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
    assert.equal(qrData,code);
    const hit=await request(customer,"GET",path+"/qr");
    assert.equal(hit.headers.get("cache-control"),"private, no-store");
    assert.deepEqual(Buffer.from(await hit.arrayBuffer()),png);
    for(const [actor,status] of [[null,401],[other,404],[staff,403],[owner,403]])
        assert.equal((await request(actor,"GET",path+"/qr")).status,status);
    assert.equal(qrCalls,2);
    const wrongCode=(code[0]==="0"?"1":"0")+code.slice(1);
    assert.equal((await request(staff,"POST",path+"/claim",{code:wrongCode})).status,409);
    assert.equal((await request(staff,"POST",path+"/claim",{code})).status,200);
    assert.equal((await request(customer,"GET",path+"/qr")).status,409);
    assert.equal(qrCalls,2);
    for(const denied of [customer,staff,owner]) assert.equal((await request(denied,"GET",documentPath)).status,404);
    assert.equal((await request(staff,"POST",path+"/claim",{code})).status,409);
    const collected=await (await request(customer,"GET",path)).json();
    assert.deepEqual([collected.status,collected.hasDocument,collected.pageRange,collected.pages,collected.totalCentavos],
        ["completed",false,"1-3, 5, 8-10",7,7800]);
    const history=await (await request(customer,"GET",path+"/payments")).json();
    assert.equal(history.length,1);
    assert.deepEqual([history[0].status,history[0].amountCentavos,history[0].currency,history[0].paidAt],
        ["paid",7800,"PHP",paidAt]);
    const date=new Date(Date.parse(paidAt)+8*3600000).toISOString().slice(0,10);
    const report=await (await request(owner,"GET","reports/sales?date="+date)).json();
    assert.deepEqual(report.provider,{count:1,totalCentavos:7800});
    assert.equal((await request(owner,"GET","reports/sales.csv?date="+date)).status,200);
    assert.equal((await request(customer,"POST","auth/logout")).status,204);
    assert.equal((await request(customer,"GET",path)).status,401);
});
