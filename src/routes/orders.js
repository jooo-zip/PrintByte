import {Router} from "express";
import {requireValue,validInteger} from "../services/pricing.js";
import {paymentService} from "../services/payments.js";
import {saveUpload} from "./order-upload.js";

// Browser routes use the shared session. The webhook authenticates independently.
export function ordersRouter({db,identify,sameOrigin,payments=paymentService({db})}) {
    const router=Router();
    function route(method,path,operation,code=200) {
        const middleware=method==="get"?[identify]:[sameOrigin,identify];
        router[method](path,...middleware,async(req,res)=>{
            const actorId=req.user?.id;
            requireValue(validInteger(actorId,1,Number.MAX_SAFE_INTEGER),"UNAUTHORIZED","Sign in to continue.");
            const args={actorId,input:req.body};
            if (req.params.id!==undefined) {
                const id=Number(req.params.id);
                requireValue(/^[1-9]\d*$/.test(req.params.id) && Number.isSafeInteger(id),"INVALID","Invalid ID.");
                if (operation==="updateRate") args.id=id;
                else args.orderId=id;
            }
            if (["checkout","cancelOrder","deleteOrder"].includes(operation))
                requireValue(req.body===undefined || (req.body && !Array.isArray(req.body) && !Object.keys(req.body).length),"INVALID","Unexpected request fields.");
            if (operation==="checkout") {
                const result=await payments.checkout(actorId,args.orderId);
                return res.status(result.code).json(result.body);
            }
            if (operation==="cancelCheckout") {
                requireValue(req.body && Object.keys(req.body).length===1 && typeof req.body.attemptRef==="string" &&
                    req.body.attemptRef.length>0,"INVALID","Supply the checkout attempt reference.");
                return res.json(await payments.cancelCheckout(actorId,args.orderId,req.body.attemptRef));
            }
            const result=operation==="saveOrder" ? await saveUpload(req,res,db,args) : await db.execute(operation,args);
            if (operation==="getDocument") {
                res.attachment(result.filename);
                res.set("Content-Disposition", res.get("Content-Disposition").replace(/^attachment/, "inline"));
                return res.set("Cache-Control","private, no-store").type("application/pdf").send(Buffer.from(result.contents));
            }
            if (code===204) return res.status(code).end();
            res.status(code).json(result);
        });
    }
    route("get","/pricing","listRates");
    route("put","/pricing/:id","updateRate");
    route("post","/pricing/quote","quote");
    route("get","/orders","listOrders");
    route("get","/orders/:id","getOrder");
    route("get","/orders/:id/document","getDocument");
    route("post","/orders","saveOrder",201);
    route("put","/orders/:id","saveOrder");
    route("delete","/orders/:id","deleteOrder",204);
    route("post","/orders/:id/cancel","cancelOrder");
    route("get","/orders/:id/payments","listPayments");
    route("post","/orders/:id/payments","checkout");
    route("post","/orders/:id/payments/cancel","cancelCheckout");
    router.post("/payments/webhook",async(req,res)=>{
        await payments.webhook(req.headersDistinct,req.body);
        res.status(204).end();
    });
    router.use((error,req,res,next)=>{
        const status={INVALID:400,UNAUTHORIZED:401,FORBIDDEN:403,MISSING:404,CONFLICT:409,TOO_LARGE:413,UNAVAILABLE:503}[error.code];
        res.status(status || 500).json({error:status?error.publicMessage:"Request could not be completed."});
    });
    return router;
}
