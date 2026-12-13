import {Router} from "express";
import bcrypt from "bcryptjs";
import {check} from "./store.js";
import {salesCsv} from "./export.js";
import {salesWorkbook} from "./sales-workbook.js";
import {createQrCache,qrImage} from "./qr.js";

// Inject Batch 02's requireUser(db), sameOrigin(origin), allowRoles and authInput.
export function operationsRouter({db,identify,sameOrigin,allowRoles,authInput,qr=qrImage}) {
    const router=Router();
    const qrCache=createQrCache();
    function add(method,path,roles,fn) {
        router[method](path,sameOrigin,identify,allowRoles(...roles),async(req,res)=>{
            try {
                const id=Number(req.params.id);
                if(req.params.id!==undefined) check(/^[1-9]\d*$/.test(req.params.id) && Number.isSafeInteger(id),"INVALID","Invalid ID.");
                const run=(op,args={})=>db.execute(op,{...args,actorId:req.user.id});
                res.set("Cache-Control","private, no-store");
                await fn({req,res,run,id});
            } catch(error) {
                const status={INVALID:400,UNAUTHORIZED:401,FORBIDDEN:403,MISSING:404,CONFLICT:409,UNAVAILABLE:503}[error.code] || 500;
                res.status(status).json({error:status===500?"Operation failed.":error.publicMessage});
            }
        });
    }
    function only(body,key) {check(body && Object.keys(body).length===1 && Object.hasOwn(body,key),"INVALID","Unexpected fields.");return body[key];}
    const ops=["staff","owner"],owner=["owner"],customer=["customer"];
    add("get","/queue",ops,async({res,run})=>res.json(await run("queue")));
    add("patch","/orders/:id/status",ops,async({req,res,run,id})=>res.json(await run("advanceOrder",{orderId:id,status:only(req.body,"status")})));
    add("post","/orders/:id/claim",ops,async({req,res,run,id})=>{
        const code=only(req.body,"code");
        const result=await run("consumeClaim",{orderId:id,code});
        qrCache.remove(code);
        res.json(result);
    });
    add("get","/orders/:id/claim",customer,async({res,run,id})=>res.json(await run("customerClaim",{orderId:id})));
    add("get","/orders/:id/qr",customer,async({res,run,id})=>{
        const {code}=await run("customerClaim",{orderId:id});
        const cached=qrCache.get(code);
        const image=cached ?? await qr(code);
        check((await run("customerClaim",{orderId:id})).code===code,"CONFLICT","Claim changed.");
        if (!cached) qrCache.set(code,image);
        res.type("png").send(image);
    });
    for(const [extension,exportReport] of [["",null],[".csv",salesCsv],[".xlsx",salesWorkbook]]) add("get","/reports/sales"+extension,owner,async({req,res,run})=>{
        const report=await run("salesForDay",{date:req.query.date});
        if(exportReport) {
            const file=await exportReport(report);
            res.attachment("printbyte-sales-"+report.date+extension).send(file);
        }
        else res.json(report);
    });
    add("get","/users",owner,async({req,res,run})=>{
        check(req.query.role==="staff","INVALID","Select staff.");res.json(await run("listStaff"));
    });
    add("post","/users",owner,async({req,res,run})=>{
        const data=authInput(req.body,true);
        check(data,"INVALID","Check staff name, email and password.");
        res.status(201).json(await run("createStaff",{name:data.name,email:data.email,passwordHash:await bcrypt.hash(data.password,10)}));
    });
    add("patch","/users/:id",owner,async({req,res,run,id})=>{
        check(only(req.body,"active")===false,"INVALID","Only deactivation is supported.");
        res.json(await run("deactivateStaff",{id}));
    });
    return router;
}
