import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {DatabaseSync} from "node:sqlite";
import express from "express";
import {request as httpRequest} from "node:http";
import {createApp} from "../src/app.js";
import {openDatabase} from "../src/db/database.js";
import {paymentService} from "../src/services/payments.js";
import {paymentSessions,centavos} from "../src/services/xendit.js";
import {ordersRouter} from "../src/routes/orders.js";

const specs={paperSize:"a4",colorMode:"bw",bindingType:"soft",pages:10,copies:2};
const input={...specs,filename:" Sample.pdf "};
const schema=await readFile(new URL("../src/db/schema.sql",import.meta.url),"utf8");
async function fixture(t) {
    const dir=await mkdtemp(path.join(tmpdir(),"printbyte-orders-"));
    const dbPath=path.join(dir,"fixture.sqlite");
    const sql=new DatabaseSync(dbPath);
    sql.exec(schema);
    const now=new Date().toISOString();
    const insertUser=sql.prepare("INSERT INTO users(name,email,role,password_hash,created_at) VALUES('Fixture',?,?,?,?)");
    ["customer","customer","staff","owner"].forEach((role,i)=>insertUser.run(i+"@example.invalid",role,"x".repeat(60),now));
    const rate=sql.prepare("INSERT INTO pricing_rates(kind,paper_size,color_mode,binding_type,amount_centavos,updated_at) VALUES(?,?,?,?,?,?)");
    for(const size of ["a4","short","long"]) {
        rate.run("paper",size,"bw",null,size==="long"?300:200,now);
        rate.run("paper",size,"color",null,size==="long"?700:500,now);
    }
    for(const [type,fee] of Object.entries({none:0,soft:2500,hard:5000})) rate.run("binding",null,null,type,fee,now);
    const db=await openDatabase({dbPath});
    t.after(async()=>{await db.close();sql.close();await rm(dir,{recursive:true,force:true});});
    const run=(name,args={})=>db.execute(name,{actorId:1,...args});
    const order=await run("saveOrder",{input});
    const orderId=order.id;
    const state={creates:0,cancels:0,session:null,payment:null};
    const fakeKey="xnd_development_"+randomUUID();
    const provider=paymentSessions({merchantId:"fixture",testKey:fakeKey,transport:async(url,options)=>{
        assert.equal(options.headers.Authorization,"Basic "+Buffer.from(fakeKey+":").toString("base64"));
        assert.equal(options.redirect,"error");
        assert.ok(options.signal instanceof AbortSignal);
        if(url.endsWith("/cancel")){
            assert.equal(url,"https://api.xendit.co/sessions/"+state.session.payment_session_id+"/cancel");
            assert.equal(options.method,"POST");
            assert.equal(options.body,undefined);
            state.cancels++;
            state.session.status="CANCELED";
            if(state.cancelTimeout) throw new Error("simulated lost cancellation response");
            return Response.json(state.session);
        }
        if(options.method==="POST"){
            assert.equal(url,"https://api.xendit.co/sessions");
            state.creates++;
            const body=JSON.parse(options.body);
            assert.deepEqual(body,{reference_id:body.reference_id,session_type:"PAY",mode:"PAYMENT_LINK",amount:90,currency:"PHP",
                country:"PH",capture_method:"AUTOMATIC",allow_save_payment_method:"DISABLED",allowed_payment_channels:["GCASH"]});
            state.session={...body,business_id:"fixture",payment_session_id:"ps-"+randomUUID(),status:"ACTIVE",
                payment_link_url:"https://checkout-staging.xendit.co/fixture"};
            if(state.timeout) throw new Error("simulated timeout after create");
            return Response.json(state.session,{status:state.createStatus ?? 201});
        }
        if(url.includes("/v3/payments/")){
            assert.equal(url,"https://api.xendit.co/v3/payments/"+state.session.payment_id);
            assert.equal(options.headers["api-version"],"2024-11-11");
            return Response.json(state.payment);
        }
        assert.equal(url,"https://api.xendit.co/sessions/"+state.session.payment_session_id);
        return Response.json(state.session);
    }});
    const limits={min:1,max:10000}; // Fictional transport only.
    const webhookToken=randomUUID();
    const callbackHeaders={"x-callback-token":[webhookToken]};
    const payments=paymentService({db,provider,limits,webhookToken});
    function completed(){
        const capture_timestamp=new Date().toISOString();
        Object.assign(state.session,{status:"COMPLETED",payment_id:"py-fixture"});
        state.payment={payment_id:"py-fixture",business_id:"fixture",request_amount:90,currency:"PHP",channel_code:"GCASH",status:"SUCCEEDED",
            captures:[{capture_amount:90,capture_id:"cap-fixture",capture_timestamp}]};
        return {event:"payment_session.completed",business_id:"fixture",data:{...state.session}};
    }
    return {db,sql,run,orderId,state,provider,payments,limits,completed,callbackHeaders,
        start:()=>payments.checkout(1,orderId),history:()=>run("listPayments",{orderId})};
}

test("all 18 rates, bounds, exact cents, invalid fields and overflow",async t=>{
    const {run,sql}=await fixture(t);
    for(const paperSize of ["a4","short","long"]) for(const colorMode of ["bw","color"])
        for(const [bindingType,fee] of Object.entries({none:0,soft:2500,hard:5000})){
            const q=await run("quote",{input:{...specs,paperSize,colorMode,bindingType}});
            const paper=colorMode==="bw"?(paperSize==="long"?300:200):(paperSize==="long"?700:500);
            assert.equal(q.totalCentavos,(paper*10+fee)*2);
        }
    for(const [pages,copies] of [[1,1],[1000,100]]) assert.equal((await run("quote",{input:{...specs,pages,copies}})).totalCentavos,(200*pages+2500)*copies);
    for(const bad of [{},{...specs,totalCentavos:1},...[
        {pages:0},{pages:1001},{copies:0},{copies:101},{copies:1.1},{pages:"1"},{pages:Number.MAX_VALUE},
        {colorMode:"rgb"},{bindingType:"glue"},{paperSize:"letter"}].map(p=>({...specs,...p}))])
        await assert.rejects(run("quote",{input:bad}),{code:"INVALID"});
    for(const filename of [" ","x".repeat(256)]) await assert.rejects(run("saveOrder",{input:{...input,filename}}),{code:"INVALID"});
    sql.exec("UPDATE pricing_rates SET amount_centavos=9007199254740991 WHERE id=1");
    await assert.rejects(run("quote",{input:specs}),{code:"INVALID"});
    sql.exec("UPDATE pricing_rates SET active=0 WHERE id=1");
    await assert.rejects(run("quote",{input:specs}),{code:"UNAVAILABLE"});
    assert.equal(centavos(90.01),9001);
    assert.ok(Number.isNaN(centavos(90.001)));
});

test("order ownership, snapshots, cancellation, deletion and active actor checks",async t=>{
    const {run,sql,orderId}=await fixture(t);
    const order=()=>run("getOrder",{orderId});
    assert.equal((await order()).filename,"Sample.pdf");
    await assert.rejects(run("updateRate",{id:1,input:{amountCentavos:300}}),{code:"FORBIDDEN"});
    await run("updateRate",{actorId:4,id:1,input:{amountCentavos:300}});
    assert.equal((await order()).totalCentavos,9000);
    assert.equal((await run("saveOrder",{input,orderId})).totalCentavos,11000);
    for(const op of ["getOrder","saveOrder","deleteOrder","cancelOrder","listPayments"])
        await assert.rejects(run(op,{actorId:2,orderId,input}),{code:"MISSING"});
    for(const actorId of [2,3]) assert.deepEqual(await run("listOrders",{actorId}),[]);
    assert.equal((await run("listOrders",{actorId:4})).length,1);
    assert.equal((await run("cancelOrder",{orderId})).status,"cancelled");
    await assert.rejects(run("saveOrder",{input,orderId}),{code:"CONFLICT"});
    const fresh=await run("saveOrder",{input});
    await run("deleteOrder",{orderId:fresh.id});
    await assert.rejects(run("getOrder",{orderId:fresh.id}),{code:"MISSING"});
    sql.exec("UPDATE users SET active=0 WHERE id=1");
    await assert.rejects(order(),{code:"UNAUTHORIZED"});
});

test("concurrent checkout reserves once, resumes only for owner, protects pending order",async t=>{
    const f=await fixture(t);
    const results=await Promise.allSettled([f.start(),f.start()]);
    assert.ok(results.some(r=>r.value?.code===201));
    assert.equal(f.state.creates,1);
    assert.equal((await f.start()).code,200);
    await assert.rejects(f.payments.checkout(2,f.orderId),{code:"MISSING"});
    for(const op of ["deleteOrder","cancelOrder","saveOrder"])
        await assert.rejects(f.run(op,{orderId:f.orderId,input}),{code:"CONFLICT"});
    assert.equal((await f.history()).length,1);
    assert.equal(f.state.creates,1);
});

test("disabled provider, zero and unsupported quotes never reserve",async t=>{
    const f=await fixture(t);
    await assert.rejects(paymentService({db:f.db}).checkout(1,f.orderId),{code:"UNAVAILABLE"});
    await assert.rejects(paymentService({db:f.db}).webhook({},{}),{code:"UNAVAILABLE"});
    f.limits.max=100;
    await assert.rejects(f.start(),{code:"INVALID"});
    f.sql.exec("UPDATE pricing_rates SET amount_centavos=0");
    assert.equal((await f.run("saveOrder",{orderId:f.orderId,input})).totalCentavos,0);
    await assert.rejects(f.start(),{code:"INVALID"});
    assert.deepEqual(await f.history(),[]);
});

for(const failure of ["timeout","provider error"]) test(failure+" keeps reservation; verified early callback can recover",async t=>{
    const f=await fixture(t);
    if(failure==="timeout") f.state.timeout=true;
    else f.state.createStatus=503;
    await assert.rejects(f.start(),{code:"UNAVAILABLE"});
    await assert.rejects(f.start(),{code:"CONFLICT"});
    assert.equal(f.state.creates,1);
    await f.payments.webhook(f.callbackHeaders,f.completed());
    assert.equal((await f.history())[0].status,"paid");
});

for(const terminal of ["EXPIRED","CANCELED"]) test(terminal+" releases only verified terminal attempt and retains history",async t=>{
    const f=await fixture(t);
    await f.start();
    f.state.session.status=terminal;
    if(terminal==="EXPIRED") await f.payments.webhook(f.callbackHeaders,{event:"payment_session.expired",business_id:"fixture",data:f.state.session});
    else await assert.rejects(f.start(),{code:"CONFLICT"});
    assert.equal((await f.history())[0].status,terminal==="EXPIRED"?"failed":"cancelled");
    await assert.rejects(f.run("deleteOrder",{orderId:f.orderId}),{code:"CONFLICT"});
    assert.equal((await f.start()).code,201);
    assert.equal((await f.history()).length,2);
});

test("webhook rejects invalid evidence, rolls back both writes, settles once at capture time",async t=>{
    const f=await fixture(t);
    await f.start();
    const event=f.completed(), webhook=()=>f.payments.webhook(f.callbackHeaders,event);
    await assert.rejects(f.payments.webhook({},event),{code:"UNAUTHORIZED"});
    for(const patch of [{amount:89},{currency:"USD"},{business_id:"foreign"},{payment_session_id:"other"},{payment_id:"other"}])
        await assert.rejects(f.payments.webhook(f.callbackHeaders,{...event,data:{...event.data,...patch}}),{code:"CONFLICT"});
    for(const patch of [{request_amount:91},{currency:"USD"},{business_id:"foreign"},{channel_code:"CARDS"},
        {channel_code:undefined},{status:"FAILED"},{captures:[]}]){
        const original=f.state.payment;
        f.state.payment={...original,...patch};
        await assert.rejects(webhook(),{code:"CONFLICT"});
        assert.equal((await f.history())[0].status,"pending");
        f.state.payment=original;
    }
    const capture=f.state.payment.captures[0];
    capture.capture_amount=89;
    await assert.rejects(webhook(),{code:"CONFLICT"});
    capture.capture_amount=90;
    f.sql.exec("CREATE TRIGGER fail_queue BEFORE UPDATE ON job_orders BEGIN SELECT RAISE(ABORT,'fixture'); END");
    await assert.rejects(webhook());
    assert.equal((await f.history())[0].status,"pending");
    f.sql.exec("DROP TRIGGER fail_queue");
    await Promise.all([webhook(),webhook()]);
    const order=await f.run("getOrder",{orderId:f.orderId});
    assert.equal(order.status,"queued");
    assert.equal(order.paidAt,capture.capture_timestamp);
    const [payment]=await f.history();
    assert.equal(payment.paidAt,order.paidAt);
    assert.equal(payment.source,"provider");
    assert.equal(f.state.creates,1);
    assert.equal((await f.history()).length,1);
    assert.deepEqual(Object.keys((await f.run("listPayments",{orderId:f.orderId,actorId:3}))[0]).sort(),["amountCentavos","source","status"]);
    await assert.rejects(f.start(),{code:"CONFLICT"});
});

test("isolated HTTP routes enforce input, identity, ownership and checkout response codes",async t=>{
    const f=await fixture(t);
    let actorId=1;
    const app=express();
    app.use(express.json());
    app.use("/api",ordersRouter({db:f.db,payments:f.payments,
        identify:(req,res,next)=>{req.user={id:actorId};next();},
        sameOrigin:(req,res,next)=>req.headers.origin==="https://fixture.invalid"?next():res.sendStatus(403)}));
    const server=app.listen(0,"127.0.0.1");
    await once(server,"listening");
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base="http://127.0.0.1:"+server.address().port+"/api/";
    const request=(path,method="GET",body)=>fetch(base+path,{method,headers:{origin:"https://fixture.invalid","content-type":"application/json"},body:body&&JSON.stringify(body)});
    assert.equal((await request("orders","POST",input)).status,201);
    assert.equal((await request("pricing/quote","POST",specs)).status,200);
    assert.equal((await request("orders","POST",{...input,customerId:4})).status,400);
    assert.equal((await request("orders/invalid")).status,400);
    assert.equal((await fetch(base+"orders",{method:"POST"})).status,403);
    const path="orders/"+f.orderId+"/payments";
    assert.equal((await request(path,"POST",{amount:1})).status,400);
    assert.equal((await request(path,"POST")).status,201);
    assert.equal((await request(path,"POST")).status,200);
    const [summary]=await (await request(path)).json();
    assert.equal(summary.status,"pending");
    assert.equal(summary.checkoutUrl,undefined);
    assert.equal((await request(path+"/cancel","POST",{})).status,400);
    const cancelled=await request(path+"/cancel","POST",{attemptRef:summary.attemptRef});
    assert.equal(cancelled.status,200);
    assert.equal((await cancelled.json()).status,"cancelled");
    actorId=2;assert.equal((await request(path)).status,404);
    actorId=3;assert.equal((await request("orders","POST",input)).status,403);
    actorId=undefined;assert.equal((await request("orders")).status,401);
});

test("assets load and mounted routes protect signed-out orders and disabled settlement",async t=>{
    const f=await fixture(t);
    const app=createApp({db:f.db,secret:randomUUID(),appUrl:"http://localhost"});
    const server=app.listen(0,"127.0.0.1");
    await once(server,"listening");
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base="http://127.0.0.1:"+server.address().port;
    for(const asset of ["/orders.html","/orders.js","/orders.css"])
        assert.equal((await fetch(base+asset)).status,200);
    assert.equal((await fetch(base+"/api/orders")).status,401);
    assert.equal((await fetch(base+"/api/payments/webhook",{method:"POST"})).status,503);
});

test("invalid key configuration, unsafe checkout URL and unsuccessful payment try fail closed",async t=>{
    assert.throws(()=>paymentSessions({testKey:"fixture",merchantId:"fixture",channel:"FIXTURE",transport:fetch}),{code:"UNAVAILABLE"});
    const f=await fixture(t);
    const original=f.provider.create;
    f.provider.create=async attempt=>({...await original(attempt),payment_link_url:"https://example.invalid/"});
    await assert.rejects(f.start(),{code:"CONFLICT"});
    await assert.rejects(f.start(),{code:"CONFLICT"});
    await assert.rejects(f.payments.webhook(f.callbackHeaders,{business_id:"fixture",event:"payment.failure",data:f.state.session}),{code:"CONFLICT"});
    assert.equal((await f.history())[0].status,"pending");
    assert.equal(f.state.creates,1);
});

test("checkout winning an edit race preserves its amount; terminal attempts keep original terms",async t=>{
    const f=await fixture(t);
    const [checkout,edit]=await Promise.allSettled([f.start(),f.run("saveOrder",{orderId:f.orderId,input:{...input,copies:3}})]);
    assert.equal(checkout.value.code,201);
    assert.equal(edit.reason.code,"CONFLICT");
    f.state.session.status="CANCELED";
    await assert.rejects(f.start(),{code:"CONFLICT"});
    assert.equal((await f.run("saveOrder",{orderId:f.orderId,input:{...input,copies:3}})).totalCentavos,13500);
    assert.equal((await f.history())[0].amountCentavos,9000);
});

test("webhook HTTP authentication requires exactly one matching callback token",async t=>{
    const f=await fixture(t);
    await f.start();
    const event=f.completed();
    const [token]=f.callbackHeaders["x-callback-token"];
    const app=express();
    app.use(express.json());
    app.use("/api",ordersRouter({db:f.db,payments:f.payments,
        identify:(_req,res)=>res.sendStatus(401),sameOrigin:(_req,res)=>res.sendStatus(403)}));
    const server=app.listen(0,"127.0.0.1");
    await once(server,"listening");
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    function notify(headers,body=event) {
        return new Promise((resolve,reject)=>{
            const req=httpRequest({host:"127.0.0.1",port:server.address().port,method:"POST",
                path:"/api/payments/webhook",headers:{"content-type":"application/json",...headers}},res=>{
                res.resume();
                res.once("end",()=>resolve(res.statusCode));
            });
            req.once("error",reject);
            req.end(JSON.stringify(body));
        });
    }
    for(const headers of [{},{authorization:token},{"x-callback-token":"wrong"},{"x-callback-token":[token,token]},
        {"x-callback-token":[token,"wrong"]},{"x-callback-token":token+","+token}])
        assert.equal(await notify(headers),401);
    for(const [type,status] of [["completed","COMPLETED"],["expired","EXPIRED"]]){
        const dummy={...event,event:"payment_session."+type,data:{...event.data,status,reference_id:randomUUID()}};
        assert.equal(await notify({"X-Callback-Token":token},dummy),404);
    }
    assert.equal((await f.history())[0].status,"pending");
    assert.equal((await f.run("getOrder",{orderId:f.orderId})).status,"awaiting_payment");
    assert.equal(await notify({"X-Callback-Token":token}),204);
    assert.equal((await f.history())[0].status,"paid"); // Matched mock session and full mock capture.
});

test("missing configuration disables settlement even with a configured provider or token alone",async t=>{
    const f=await fixture(t);
    for(const settings of [{provider:f.provider},{provider:f.provider,webhookToken:"  "},{webhookToken:randomUUID()}])
        await assert.rejects(paymentService({db:f.db,...settings}).webhook(f.callbackHeaders,{}),{code:"UNAVAILABLE"});
});

test("private runtime business ID pins session identity and staging checkout hostname is accepted",async t=>{
    // This node:test file runs in its own process. Use only a generated configuration value.
    const name="XENDIT_BUSINESS_ID", trusted=randomUUID();
    process.env[name]=trusted;
    try {
        const config={testKey:"xnd_development_"+randomUUID(),transport:async()=>{throw Error("unexpected request");}};
        assert.equal(paymentSessions(config).merchantId,trusted);
        delete process.env[name];
        assert.throws(()=>paymentSessions(config),{code:"UNAVAILABLE"});
        assert.throws(()=>paymentSessions({...config,merchantId:"  "}),{code:"UNAVAILABLE"});
    } finally {delete process.env[name];}
    const f=await fixture(t);
    const created=await f.start();
    assert.equal(new URL(created.body.checkoutUrl).hostname,"checkout-staging.xendit.co");
    f.state.session.business_id="other";
    await assert.rejects(f.start(),{code:"CONFLICT"});
    assert.equal((await f.history())[0].status,"pending");
});

test("cancellation requires the owning customer, exact attempt and active unpaid matching session",async t=>{
    const f=await fixture(t);
    const {body:{attemptRef}}=await f.start();
    const cancel=(actorId=1,ref=attemptRef)=>f.payments.cancelCheckout(actorId,f.orderId,ref);
    await assert.rejects(cancel(2),{code:"MISSING"});
    await assert.rejects(cancel(3),{code:"FORBIDDEN"});
    await assert.rejects(cancel(1,"stale"),{code:"CONFLICT"});
    const original={...f.state.session};
    for(const patch of [{status:"COMPLETED"},{payment_id:"payment-fixture"},{business_id:"other"},{amount:91}]){
        f.state.session={...original,...patch};
        await assert.rejects(cancel(),{code:"CONFLICT"});
    }
    assert.equal(f.state.cancels,0);
    f.state.session=original;
    assert.deepEqual(await cancel(),{attemptRef,status:"cancelled"});
    await assert.rejects(cancel(),{code:"CONFLICT"});
    assert.equal(f.state.cancels,1);
    assert.equal((await f.run("getOrder",{orderId:f.orderId})).status,"awaiting_payment");
    assert.equal((await f.start()).code,201);
    await assert.rejects(cancel(),{code:"CONFLICT"});
    assert.equal(f.state.cancels,1);
});

test("ambiguous cancellation keeps the reservation until provider reconciliation",async t=>{
    const f=await fixture(t);
    const {body:{attemptRef}}=await f.start();
    f.state.cancelTimeout=true;
    await assert.rejects(f.payments.cancelCheckout(1,f.orderId,attemptRef),{code:"UNAVAILABLE"});
    assert.equal((await f.history())[0].status,"pending");
    await assert.rejects(f.start(),{code:"CONFLICT"});
    assert.equal((await f.history())[0].status,"cancelled");
    assert.equal(f.state.creates,1);
});
