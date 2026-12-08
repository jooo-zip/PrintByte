const el=id=>document.getElementById(id);
const form=el("specs"), fields=form.querySelector("fieldset");
const money=n=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"}).format(n/100);
let editing, busy=false;
async function api(path,method="GET",body) {
    const res=await fetch("/api/"+path,{method,headers:body?{"Content-Type":"application/json"}:{},body:body && JSON.stringify(body)});
    const result=res.status===204?null:await res.json();
    if (!res.ok) throw Object.assign(new Error(result.error), {status: res.status});
    return result;
}
async function act(fn) {
    if (busy) return;
    busy=true; el("message").textContent="Working…";
    try {el("message").textContent=await fn() || "Updated.";}
    catch(error){el("message").textContent=error.message;}
    finally {busy=false;}
}
function specs(){
    const input=Object.fromEntries(new FormData(form));
    return {...input,pages:Number(input.pages),copies:Number(input.copies)};
}
function clearQuote() {
    el("quote-total").textContent = "—";
    el("breakdown").textContent = "Calculate a quote to see your total in pesos.";
}
function reset(){editing=undefined; form.reset(); el("save").textContent="Save order"; el("stop-edit").hidden=true; clearQuote();}
el("stop-edit").onclick=reset;
form.oninput=clearQuote;
el("quote").onclick=()=>act(async()=>{
    const {filename,...input}=specs();
    const q=await api("pricing/quote","POST",input);
    const current = specs();
    if (Object.keys(input).some(key => current[key] !== input[key])) return "Specifications changed. Calculate a new quote.";
    el("quote-total").textContent = money(q.totalCentavos);
    el("breakdown").textContent="("+money(q.paperRateCentavos)+" × "+input.pages+" pages + "+money(q.bindingRateCentavos)+" binding) × "+input.copies+" copies";
    return "Quote ready.";
});
form.onsubmit=e=>{e.preventDefault();act(async()=>{
    await api(editing?"orders/"+editing:"orders",editing?"PUT":"POST",specs());
    reset(); await refresh(); return "Order saved.";
});};
async function refresh(){
    fields.disabled=true;
    el("history").replaceChildren();
    const orders=await api("orders");
    fields.disabled=false;
    const history=el("history");
    history.replaceChildren();
    if (!orders.length) history.textContent="No orders yet.";
    for (const o of orders){
        const card=document.createElement("article"), path="orders/"+o.id;
        const title=document.createElement("h3");
        card.className="record";
        title.textContent="Order "+o.id+" · "+o.filename;
        const stage=document.createElement("span");
        stage.className="badge"; stage.textContent=o.status.replaceAll("_"," ");
        const heading=document.createElement("div"); heading.className="heading-row"; heading.append(title,stage);
        const summary=document.createElement("p");
        summary.textContent=money(o.totalCentavos)+" · Payment: "+o.paymentStatus;
        const actions=document.createElement("div"); actions.className="actions";
        card.append(heading,summary,actions); history.append(card);
        function action(label,fn){
            const button=document.createElement("button");button.textContent=label;
            if (!label.toLowerCase().includes("checkout") || label==="Cancel checkout") button.className="outline";
            button.onclick=()=>act(fn);actions.append(button);
        }
        if(o.status!=="awaiting_payment") continue;
        if(!["pending","paid"].includes(o.paymentStatus)){
            action("Edit",()=>{editing=o.id;for(const input of form.querySelectorAll("[name]")) input.value=o[input.name];
                clearQuote();el("save").textContent="Save changes";el("stop-edit").hidden=false;form.elements.filename.focus();return "Editing "+o.filename;});
            action("Cancel order",async()=>{if(confirm("Cancel this order?")){await api(path+"/cancel","POST");reset();await refresh();}});
            if(o.paymentStatus==="unpaid") action("Delete",async()=>{if(confirm("Delete this order?")){await api(path,"DELETE");reset();await refresh();}});
        }
        if(o.paymentStatus==="pending") action("Cancel checkout",async()=>{
            const attempts=await api(path+"/payments");
            const pending=attempts.find(attempt=>attempt.status==="pending");
            if(pending && confirm("Cancel the pending checkout for this order?")){
                await api(path+"/payments/cancel","POST",{attemptRef:pending.attemptRef});
            }
            await refresh();
        });
        action(o.paymentStatus==="pending"?"Resume checkout":"Start test checkout",async()=>{
            const result=await api(path+"/payments","POST");
            location.assign(result.checkoutUrl);
        });
    }
}
el("refresh").onclick=()=>act(refresh);
act(async()=>{
    let user;
    try { user=await api("auth/me"); }
    catch (error) {
        if (error.status===401) { location.replace("/account.html"); return; }
        throw error;
    }
    if(user.role!=="customer"){location.replace("/operations.html");return;}
    await refresh();
});
