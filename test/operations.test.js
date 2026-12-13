import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {schema} from "../src/db/worker.js";
import {randomBytes} from "node:crypto";
import {runOperations,dayBounds} from "../src/operations/store.js";
import {createQrCache,qrImage} from "../src/operations/qr.js";
import {cell,salesCsv} from "../src/operations/export.js";
import {operationsRouter} from "../src/operations/routes.js";
import {strFromU8,unzipSync} from "fflate";
import express from "express";
import bcrypt from "bcryptjs";

const start="2020-12-05T16:00:00.000Z",end="2020-12-06T16:00:00.000Z",created="2020-12-01T00:00:00.000Z";
function fixture(t) {
    const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON");db.exec(schema);t.after(()=>db.close());
    for(const [i,role] of ["customer","staff","owner","customer"].entries())db.prepare("INSERT INTO users(name,email,password_hash,role,created_at) VALUES('Sample',?,?,?,?)")
        .run(i+"@example.invalid","x".repeat(60),role,created);
    function order(status,source,when,amount=200){
        const paid=status==="queued";
        const id=db.prepare(`INSERT INTO job_orders(customer_id,filename,paper_size,color_mode,pages,copies,binding_type,paper_rate_centavos,binding_rate_centavos,total_centavos,status,created_at,updated_at,paid_at)
            VALUES(1,'Sample.pdf','a4','bw',1,1,'none',?,0,?,?,?,?,?)`).run(amount,amount,status,created,when,paid?when:null).lastInsertRowid;
        db.prepare(`INSERT INTO payments(order_id,attempt_ref,provider_ref,status,amount_centavos,currency,source,created_at,updated_at,paid_at)
            VALUES(?,?,?,?,?,'PHP',?,?,?,?)`).run(id,"attempt"+id,source==="provider"?"fixture"+id:null,paid?"paid":"pending",amount,source,created,when,paid?when:null);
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
test("owner XLSX agrees with JSON and CSV at Manila boundaries and on empty days", async t => {
    const {run,order} = fixture(t);
    order("queued","seed","2020-12-05T15:59:59.999Z");
    const seed = order("queued","seed",start,12345);
    const provider = order("queued","provider","2020-12-06T15:59:59.999Z",901);
    order("queued","provider",end);
    order("awaiting_payment","provider",start);
    const app = express();
    let actor = {id:3,role:"owner"};
    app.use("/api", operationsRouter({
        db: {execute: async (name,args) => run(name,args.actorId,args)},
        identify: (req,res,next) => {
            if (!actor) return res.sendStatus(401);
            req.user = actor;
            next();
        },
        sameOrigin: (req,res,next) => next(),
        allowRoles: (...roles) => (req,res,next) => roles.includes(req.user.role) ? next() : res.sendStatus(403)
    }));
    const server = await new Promise(resolve => {
        const listener = app.listen(0,"127.0.0.1",() => resolve(listener));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    const request = (extension, date = "2020-12-06") =>
        fetch(`http://127.0.0.1:${server.address().port}/api/reports/sales${extension}?date=${date}`);
    for (const restricted of [null,{id:2,role:"staff"},{id:1,role:"customer"}]) {
        actor = restricted;
        assert.equal((await request(".xlsx")).status, restricted ? 403 : 401);
    }
    actor = {id:3,role:"owner"};
    assert.equal((await request(".xlsx","2020-02-30")).status,400);
    assert.equal((await request(".xlsx","")).status,400);
    const report = await (await request("")).json();
    assert.deepEqual(report.rows.map(r => r.orderId),[seed,provider]);
    assert.deepEqual([report.count,report.totalCentavos],[2,13246]);
    const csv = await (await request(".csv")).text();
    assert.deepEqual(csv.trim().split(/\r?\n/).slice(1),report.rows.map(r =>
        [r.orderId,r.source,r.amountCentavos,r.paidAt].map(cell).join(",")));
    async function workbook(date) {
        const response = await request(".xlsx",date);
        assert.equal(response.status,200);
        assert.equal(response.headers.get("cache-control"),"private, no-store");
        assert.equal(response.headers.get("content-type"),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        assert.equal(response.headers.get("content-disposition"),`attachment; filename=printbyte-sales-${date}.xlsx`);
        const parts = unzipSync(new Uint8Array(await response.arrayBuffer()));
        const xml = path => strFromU8(parts[path]);
        assert.match(xml("[Content_Types].xml"),/PartName="\/xl\/worksheets\/sheet1.xml"/);
        assert.match(xml("_rels/.rels"),/Target="xl\/workbook.xml"/);
        assert.match(xml("xl/workbook.xml"),/<sheets><sheet name="Daily Sales" sheetId="1" r:id="rId1"\/><\/sheets>/);
        assert.match(xml("xl/_rels/workbook.xml.rels"),/Id="rId1"[^>]+Target="worksheets\/sheet1.xml"/);
        assert.match(xml("xl/_rels/workbook.xml.rels"),/Target="styles.xml"/);
        return {sheet:xml("xl/worksheets/sheet1.xml"),styles:xml("xl/styles.xml")};
    }
    function cellXml(sheet,address) {
        const match = sheet.match(new RegExp(`<c r="${address}"[^>]*>(.*?)</c>`));
        assert.ok(match,`Missing cell ${address}`);
        return match[1];
    }
    function number(sheet,address) {
        const match = cellXml(sheet,address).match(/<v>(-?\d+(?:\.\d+)?)<\/v>/);
        assert.ok(match,`Missing numeric value for ${address}`);
        return Number(match[1]);
    }
    const {sheet,styles} = await workbook(report.date);
    assert.match(sheet,/<autoFilter ref="A11:E13"/);
    assert.match(sheet,/<pane ySplit="11" topLeftCell="A12"[^>]+state="frozen"/);
    assert.match(sheet,/<col min="4" max="4" width="28" customWidth="1"/);
    assert.match(sheet,/<mergeCell ref="A1:E1"/);
    assert.match(styles,/numFmtId="164" formatCode="&quot;₱&quot;#,##0\.00"/);
    assert.match(styles,/numFmtId="165" formatCode="mmm dd, yyyy"/);
    assert.match(styles,/numFmtId="166" formatCode="hh:mm:ss AM\/PM"/);
    assert.match(styles,/fgColor rgb="FF10263F"/);
    assert.match(styles,/fgColor rgb="FFEAF5F7"/);
    assert.match(styles,/<bottom style="thin"/);
    const xfs = [...styles.match(/<cellXfs[^>]*>(.*?)<\/cellXfs>/s)[1].matchAll(/<xf [^>]+\/>/g)].map(m => m[0]);
    function style(sheet,address) {
        const id = sheet.match(new RegExp(`<c r="${address}" s="(\\d+)"`))[1];
        return xfs[Number(id)];
    }
    assert.match(style(sheet,"A11"),/fontId="2" fillId="2"/);
    assert.match(style(sheet,"B12"),/numFmtId="165"/);
    assert.match(style(sheet,"C13"),/numFmtId="166"/);
    assert.match(style(sheet,"E12"),/numFmtId="164".*fillId="0" borderId="1"/);
    assert.match(style(sheet,"E13"),/numFmtId="164".*fillId="3" borderId="1"/);
    assert.match(style(sheet,"E14"),/numFmtId="164".*fillId="4"/);
    const excelTime = value => new Date(Math.round((value - 25569) * 86400000)).toISOString();
    assert.equal(excelTime(number(sheet,"B12")),"2020-12-06T00:00:00.000Z");
    assert.equal(excelTime(number(sheet,"C13")),"2020-12-06T23:59:59.000Z");
    for (const [index,row] of report.rows.entries()) {
        assert.equal(number(sheet,`A${index+12}`),row.orderId);
        assert.equal(number(sheet,`E${index+12}`),row.amountCentavos/100);
        assert.match(cellXml(sheet,`D${index+12}`),row.source==="seed" ? /Seeded demonstration/ : /Xendit Test Mode/);
    }
    for (const [address,formula,result] of [
        ["B7","COUNTIF(D12:D13,A7)",report.seed.count],
        ["C7","ROUND(SUMIF(D12:D13,A7,E12:E13),2)",report.seed.totalCentavos/100],
        ["B8","COUNTIF(D12:D13,A8)",report.provider.count],
        ["C8","ROUND(SUMIF(D12:D13,A8,E12:E13),2)",report.provider.totalCentavos/100],
        ["B9","COUNT(A12:A13)",2],["C9","ROUND(SUM(E12:E13),2)",132.46],["E14","C9",132.46]
    ]) assert.equal(cellXml(sheet,address),`<f>${formula}</f><v>${result}</v>`);
    const {sheet:empty} = await workbook("2020-12-04");
    assert.match(cellXml(empty,"A13"),/No paid transactions for this date\./);
    assert.doesNotMatch(empty,/<c r="A12"/);
    assert.equal(cellXml(empty,"B9"),"<f>COUNT(A12:A12)</f><v>0</v>");
    assert.equal(cellXml(empty,"C9"),"<f>ROUND(SUM(E12:E12),2)</f><v>0</v>");
    assert.equal(cellXml(empty,"E14"),"<f>C9</f><v>0</v>");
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
