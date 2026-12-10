import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {schema} from "../src/db/worker.js";
import {randomBytes} from "node:crypto";
import {runOperations,dayBounds} from "../src/operations/store.js";
import {createQrCache,qrImage} from "../src/operations/qr.js";
import {cell,salesCsv} from "../src/operations/export.js";
import {operationsRouter} from "../src/operations/routes.js";
import express from "express";
import bcrypt from "bcryptjs";

const start="2020-12-05T16:00:00.000Z",end="2020-12-06T16:00:00.000Z",created="2020-12-01T00:00:00.000Z";
function fixture(t) {
    const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON");db.exec(schema);t.after(()=>db.close());
    for(const [i,role] of ["customer","staff","owner","customer"].entries())db.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES('Sample',?,?,?,?)")
        .run(i+"@example.invalid","x".repeat(60),role,created);
    function order(status,source,when){
        const paid=status==="queued";
        const id=db.prepare(`INSERT INTO job_orders(customer_id,filename,paper_size,color_mode,pages,copies,binding_type,paper_rate_centavos,binding_rate_centavos,total_centavos,status,created_at,updated_at,paid_at)
            VALUES(1,'Sample.pdf','a4','bw',1,1,'none',200,0,200,?,?,?,?)`).run(status,created,when,paid?when:null).lastInsertRowid;
        db.prepare(`INSERT INTO payments(order_id,attempt_ref,provider_ref,status,amount_centavos,currency,source,created_at,updated_at,paid_at)
            VALUES(?,?,?,?,200,'PHP',?,?,?,?)`).run(id,"attempt"+id,source==="provider"?"fixture"+id:null,paid?"paid":"pending",source,created,when,paid?when:null);
        return id;
    }
    return {db,order,run:(name,actorId,args={})=>runOperations(db,name,{...args,actorId})};
}
test("paid FIFO, one-step transitions, customer visibility and single atomic consumption",t=>{
    const {run,order,db}=fixture(t);
    const later=order("queued","seed",end),one=order("queued","seed",start),two=order("queued","seed",start),unpaid=order("awaiting_payment","provider",start);
    assert.deepEqual(run("queue",2).map(r=>r.id),[one,two,later]);assert.throws(()=>run("queue",1),{code:"FORBIDDEN"});
    const advance=(orderId,status)=>run("advanceOrder",2,{orderId,status});
    assert.throws(()=>advance(one,"ready"));assert.throws(()=>advance(unpaid,"printing"));
    for(const id of [one,two]){advance(id,"printing");advance(id,"ready");}
    assert.throws(()=>advance(one,"printing"));
    const get=(id,actor=1)=>run("customerClaim",actor,{orderId:id}).code;
    assert.throws(()=>get(one,2),{code:"FORBIDDEN"});assert.throws(()=>get(one,4),{code:"MISSING"});
    const code=get(one);assert.notEqual(code,get(two));assert.ok(!JSON.stringify(run("queue",2)).includes(code));
    const claim=value=>run("consumeClaim",2,{orderId:one,code:value});
    assert.throws(()=>claim("0".repeat(32)));assert.equal(get(one),code);
    db.exec("CREATE TRIGGER fixture_fail AFTER UPDATE ON job_orders BEGIN SELECT RAISE(ABORT,'fixture'); END");
    assert.throws(()=>claim(code));db.exec("DROP TRIGGER fixture_fail");assert.equal(get(one),code);
    assert.equal(claim(code).status,"completed");assert.throws(()=>claim(code));assert.throws(()=>get(one));
});
test("Manila boundaries, paid provenance and safe CSV",async t=>{
    const {run,order,db}=fixture(t);
    assert.deepEqual(dayBounds("2020-12-06"),[start,end]);assert.throws(()=>dayBounds("2020-02-30"));
    order("queued","seed",start);order("queued","provider","2020-12-06T15:59:59.999Z");
    order("queued","seed",end);order("queued","seed","2020-12-05T15:59:59.999Z");
    for(const state of ["pending","failed","cancelled"]){const id=order("awaiting_payment","provider",start);
        if(state!=="pending")db.prepare("UPDATE payments SET status=? WHERE order_id=?").run(state,id);}
    const r=run("salesForDay",3,{date:"2020-12-06"});
    assert.equal(r.totalCentavos,400);assert.equal(r.count,2);assert.deepEqual(r.seed,{count:1,totalCentavos:200});assert.deepEqual(r.provider,r.seed);
    assert.throws(()=>run("salesForDay",2,{date:r.date}),{code:"FORBIDDEN"});
    assert.equal((await salesCsv(r)).split("\r\n").length,4);
    assert.equal(cell('a,"b"\nc'),'"a,""b""\nc"');assert.ok(cell(" =SUM(1)").startsWith('"\''));
});
test("QR cache evicts the oldest of 17 images and expires entries at 60 seconds even after a hit", t=>{
    t.mock.timers.enable({apis:["Date","setTimeout"]});
    const cache=createQrCache(), image=Buffer.from("fixture");
    for(let i=0;i<17;i++) cache.set(i,image);
    assert.equal(cache.get(0),undefined);
    for(let i=1;i<17;i++) assert.equal(cache.get(i),image);
    cache.remove(2);
    assert.equal(cache.get(2),undefined);
    t.mock.timers.tick(59999);
    assert.equal(cache.get(1),image);
    t.mock.timers.tick(1);
    assert.equal(cache.get(1),undefined);
});

test("QR sends only opaque data and handles PNG, timeout, wrong payload and refusal",async()=>{
    const code="a".repeat(32),png=Buffer.from("89504e470d0a1a0a","hex");
    const image=await qrImage(code,{transport:async(url,opts)=>{
        assert.equal(url.origin,"https://api.qrserver.com");assert.deepEqual([...url.searchParams.keys()],["data","size","format"]);
        assert.equal(url.searchParams.get("data"),code);assert.ok(opts.signal instanceof AbortSignal);
        return new Response(png,{headers:{"content-type":"image/png"}});}});
    assert.deepEqual(image,png);
    for(const transport of [async()=>{throw Error("timeout");},async()=>new Response("busy",{status:429}),
        async()=>new Response("html"),async()=>new Response("bad",{headers:{"content-type":"image/png"}})])
        await assert.rejects(qrImage(code,{transport}),{code:"UNAVAILABLE"});
});
test("isolated HTTP staff creation, bcrypt, deactivation, owner gate and text fallback",async t=>{
    const {db,order,run}=fixture(t);let actorId=3;
    const app=express();app.use(express.json());
    const roles={1:"customer",2:"staff",3:"owner"};
    const allowRoles=(...allowed)=>(req,res,next)=>allowed.includes(req.user.role)?next():res.sendStatus(403);
    app.use("/api",operationsRouter({db:{execute:async(name,args)=>runOperations(db,name,args)},
        identify:(req,res,next)=>{req.user={id:actorId,role:roles[actorId]};next();},
        sameOrigin:(req,res,next)=>next(),allowRoles,authInput:b=>Object.keys(b).sort().join()==="email,name,password"?b:null,
        qr:async()=>{throw Object.assign(Error(),{code:"UNAVAILABLE",publicMessage:"Use text code."});}}));
    const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const call=(path,method="GET",body)=>fetch("http://127.0.0.1:"+server.address().port+"/api/"+path,{method,headers:{"content-type":"application/json"},body:body&&JSON.stringify(body)});
    const body={name:"Staff",email:"staff@example.invalid",password:randomBytes(20).toString("hex")};
    assert.equal((await call("users","POST",{...body,role:"owner"})).status,400);
    const res=await call("users","POST",body);assert.equal(res.status,201);const user=await res.json();
    assert.equal(user.role,"staff");assert.equal(user.password_hash,undefined);
    assert.ok(await bcrypt.compare(body.password,db.prepare("SELECT password_hash FROM users WHERE id=?").get(user.id).password_hash));
    db.prepare("INSERT INTO sessions VALUES('fixture',?,'{}',?)").run(user.id,end);
    assert.equal((await call("users/"+user.id,"PATCH",{active:false})).status,200);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sessions").get().n,0);
    assert.throws(()=>run("queue",user.id),{code:"UNAUTHORIZED"});
    actorId=2;assert.equal((await call("users?role=staff")).status,403);
    const orderId=order("queued","seed",start);
    for(const status of ["printing","ready"])run("advanceOrder",2,{orderId,status});
    actorId=1;assert.equal((await call("orders/"+orderId+"/qr")).status,503);
    assert.match((await (await call("orders/"+orderId+"/claim")).json()).code,/^[a-f0-9]{32}$/);
});
test("public worker dispatch reaches paid queue on disposable database",async t=>{
    const {db,order}=fixture(t);
    const {openDatabase}=await import("../src/db/database.js");
    const {mkdtemp,rm}=await import("node:fs/promises");
    const {tmpdir}=await import("node:os");
    const {join}=await import("node:path");
    const dir=await mkdtemp(join(tmpdir(),"printbyte-ops-"));
    const file=join(dir,"sample.sqlite");
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const id=order("queued","seed",start);
    db.prepare("VACUUM INTO ?").run(file);
    const worker=await openDatabase({dbPath:file});
    try {
        assert.deepEqual((await worker.execute("queue",{actorId:2})).map(row=>row.id),[id]);
        await assert.rejects(worker.execute("queue",{actorId:1}),{code:"FORBIDDEN"});
    } finally {await worker.close();}
});

test("Failed claim keeps order ready and reused code is rejected", (t) => {
    const { run, order } = fixture(t);

    const orderId = order("queued", "seed", start);

    run("advanceOrder", 2, {
        orderId,
        status: "printing"
    });

    run("advanceOrder", 2, {
        orderId,
        status: "ready"
    });

    const code = run("customerClaim", 1, {
        orderId
    }).code;

    const claim = value => run("consumeClaim", 2, {
        orderId,
        code: value
    });

    const wrongCode = code === "0".repeat(32)
        ? "1".repeat(32)
        : "0".repeat(32);

    assert.throws(() => claim(wrongCode));

    const readyOrder = run("queue", 2)
        .find(row => row.id === orderId);

    assert.equal(readyOrder.status, "ready");

    assert.equal(claim(code).status, "completed");

    assert.throws(() => claim(code));
});
