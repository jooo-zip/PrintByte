import {price,requireValue,validateSpecs,validInteger} from "../services/pricing.js";

export function actor(db,id,role) {
    const user = db.prepare("SELECT id,role FROM users WHERE id=? AND active=1").get(id ?? null);
    requireValue(user,"UNAUTHORIZED","Sign in to continue.");
    requireValue(!role || user.role === role,"FORBIDDEN","This action requires a different role.");
    return user;
}

const projection = `SELECT id,customer_id AS customerId,filename,paper_size AS paperSize,color_mode AS colorMode,
    EXISTS(SELECT 1 FROM order_documents d WHERE d.order_id=job_orders.id) AS hasDocument,
    binding_type AS bindingType,pages,copies,paper_rate_centavos AS paperRateCentavos,binding_rate_centavos AS bindingRateCentavos,
    total_centavos AS totalCentavos,'PHP' AS currency,status,created_at AS createdAt,updated_at AS updatedAt,paid_at AS paidAt,
    coalesce((SELECT status FROM payments WHERE order_id=job_orders.id ORDER BY id DESC LIMIT 1),'unpaid') AS paymentStatus,
    coalesce(s.total_pages,pages) AS totalPages,s.page_range AS pageRange
    FROM job_orders LEFT JOIN order_page_selections s ON s.order_id=job_orders.id`;

function scope(user) {
    if (user.role === "customer") return ["customer_id=?",user.id];
    if (user.role === "staff") return ["paid_at IS NOT NULL"];
    return ["1"];
}

export function visibleOrder(db,user,id) {
    requireValue(validInteger(id,1,Number.MAX_SAFE_INTEGER),"INVALID","Invalid order ID.");
    const [filter,...args] = scope(user);
    const row = db.prepare(projection+" WHERE id=? AND "+filter).get(id,...args);
    requireValue(row,"MISSING","Order not found.");
    return {...row, hasDocument: Boolean(row.hasDocument)};
}

function editable(order) {
    requireValue(order.status==="awaiting_payment" && !["paid","pending"].includes(order.paymentStatus),
        "CONFLICT","Order cannot be changed in its current state.");
}

const rates = "SELECT id,kind,paper_size AS paperSize,color_mode AS colorMode,binding_type AS bindingType,amount_centavos AS amountCentavos,active FROM pricing_rates";
export const orderOperations = {
    listRates(db,{actorId}) {
        actor(db,actorId);
        return db.prepare(rates+" WHERE active=1 ORDER BY id").all();
    },
    updateRate(db,{actorId,id,input}) {
        actor(db,actorId,"owner");
        requireValue(input && Object.keys(input).length===1 && validInteger(input.amountCentavos,0,Number.MAX_SAFE_INTEGER),"INVALID","Supply a valid amountCentavos.");
        requireValue(db.prepare("UPDATE pricing_rates SET amount_centavos=?,updated_at=? WHERE id=? AND active=1")
            .run(input.amountCentavos,new Date().toISOString(),id).changes,"MISSING","Rate not found.");
        return db.prepare(rates+" WHERE id=?").get(id);
    },
    quote(db,{actorId,input}) {
        actor(db,actorId,"customer");
        return price(db,validateSpecs(input));
    },
    listOrders(db,{actorId}) {
        const [filter,...args] = scope(actor(db,actorId));
        return db.prepare(projection+" WHERE "+filter+" ORDER BY id DESC").all(...args)
            .map(row => ({...row, hasDocument: Boolean(row.hasDocument)}));
    },
    getOrder(db,{actorId,orderId}) { return visibleOrder(db,actor(db,actorId),orderId); },
    getDocument(db,{actorId,orderId}) {
        const user = actor(db,actorId);
        const order = visibleOrder(db,user,orderId);
        if (user.role !== "customer") {
            requireValue(["queued","printing","ready"].includes(order.status) && db.prepare(
                "SELECT 1 FROM payments WHERE order_id=? AND status='paid' AND paid_at=?"
            ).get(orderId,order.paidAt),"MISSING","Document unavailable.");
        }
        const row = db.prepare("SELECT contents FROM order_documents WHERE order_id=?").get(orderId);
        requireValue(row,"MISSING","No PDF on file.");
        return {filename:order.filename, contents:row.contents};
    },
    saveOrder(db,{actorId,orderId,input,pdf}) {
        const user = actor(db,actorId,"customer");
        if (orderId !== undefined) {
            const previous = visibleOrder(db,user,orderId);
            editable(previous);
            if (!pdf) input = {...input, filename:previous.filename};
        } else {
            requireValue(pdf,"INVALID","Select one PDF document.");
        }
        input = validateSpecs(input,true);
        if (pdf) {
            requireValue(pdf instanceof Uint8Array && pdf.length > 0 && pdf.length <= 5000000,
                "INVALID","Select a nonempty PDF up to 5 MB.");
            const bytes = Buffer.from(pdf.buffer,pdf.byteOffset,pdf.byteLength);
            requireValue(/^%PDF-[12]\.\d/.test(bytes.toString("latin1",0,8)) &&
                /%%EOF\s*$/.test(bytes.toString("latin1",Math.max(0,bytes.length-1024))),
                "INVALID","The document does not look like a complete PDF.");
            const {used} = db.prepare("SELECT COALESCE(sum(length(contents)),0) AS used FROM order_documents WHERE order_id<>?")
                .get(orderId ?? 0);
            requireValue(used+bytes.length <= 100000000,"CONFLICT","Document storage is full. The order was not changed.");
        }
        const q = price(db,input);
        const values = [input.filename.trim(),input.paperSize,input.colorMode,input.bindingType,input.pages,input.copies,
            q.paperRateCentavos,q.bindingRateCentavos,q.totalCentavos,new Date().toISOString()];
        if (orderId === undefined) {
            orderId = db.prepare(`INSERT INTO job_orders(filename,paper_size,color_mode,binding_type,pages,copies,
                paper_rate_centavos,binding_rate_centavos,total_centavos,updated_at,created_at,customer_id,status)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'awaiting_payment')`).run(...values,values.at(-1),user.id).lastInsertRowid;
        } else {
            db.prepare(`UPDATE job_orders SET filename=?,paper_size=?,color_mode=?,binding_type=?,pages=?,copies=?,
                paper_rate_centavos=?,binding_rate_centavos=?,total_centavos=?,updated_at=? WHERE id=?`).run(...values,orderId);
        }
        if (input.pageRange) {
            db.prepare(`INSERT INTO order_page_selections(order_id,total_pages,page_range) VALUES(?,?,?)
                ON CONFLICT(order_id) DO UPDATE SET total_pages=excluded.total_pages,page_range=excluded.page_range`)
                .run(orderId,input.totalPages,input.pageRange);
        } else {
            db.prepare("DELETE FROM order_page_selections WHERE order_id=?").run(orderId);
        }
        if (pdf) db.prepare("INSERT INTO order_documents(order_id,contents) VALUES(?,?) ON CONFLICT(order_id) DO UPDATE SET contents=excluded.contents")
            .run(orderId,pdf);
        return visibleOrder(db,user,orderId);
    },
    cancelOrder(db,{actorId,orderId}) {
        const user = actor(db,actorId,"customer");
        editable(visibleOrder(db,user,orderId));
        db.prepare("UPDATE job_orders SET status='cancelled',updated_at=? WHERE id=?").run(new Date().toISOString(),orderId);
        db.prepare("DELETE FROM order_documents WHERE order_id=?").run(orderId);
        return visibleOrder(db,user,orderId);
    },
    deleteOrder(db,{actorId,orderId}) {
        const order = visibleOrder(db,actor(db,actorId,"customer"),orderId);
        editable(order);
        requireValue(order.paymentStatus==="unpaid","CONFLICT","Retain orders with payment history.");
        db.prepare("DELETE FROM job_orders WHERE id=?").run(orderId);
    }
};
