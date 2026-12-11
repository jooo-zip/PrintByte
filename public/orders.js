import { printDetails, selectPages } from "./page-selection.js";
const el=id=>document.getElementById(id);
const form=el("specs"), fields=form.querySelector("fieldset");
const money=n=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"}).format(n/100);
let editing, busy=false;
async function api(path,method="GET",body) {
    const multipart = body instanceof FormData;
    const res=await fetch("/api/"+path,{method,headers:body && !multipart?{"Content-Type":"application/json"}:{},body:multipart?body:body && JSON.stringify(body)});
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
    const data=new FormData(form);
    data.delete("document");
    const input=Object.fromEntries(data);
    return {...input,totalPages:Number(input.totalPages),copies:Number(input.copies)};
}
function clearQuote() {
    const {totalPages, pageMode, pageRange} = form.elements;
    const custom = pageMode.value === "custom";
    el("range-label").hidden = !custom;
    pageRange.disabled = !custom;
    pageRange.setCustomValidity("");
    try {
        const selection = selectPages(Number(totalPages.value),pageMode.value,custom ? pageRange.value : undefined);
        el("page-count").textContent = "Pages to print per copy: " + selection.pages;
    } catch (error) {
        el("page-count").textContent = error.message;
        if (custom) pageRange.setCustomValidity(error.message);
    }
    el("quote-total").textContent = "—";
    el("breakdown").textContent = "Calculate the price to see your total in pesos.";
}
function reset(){editing=undefined; form.reset(); form.elements.document.required=true; el("document-note").textContent="Choose one PDF and enter its page count below."; el("save").textContent="Save order"; el("stop-edit").hidden=true; clearQuote();}
el("stop-edit").onclick=reset;
form.oninput=clearQuote;
el("quote").onclick=()=>act(async()=>{
    const input=specs();
    const selection=selectPages(input.totalPages,input.pageMode,input.pageRange);
    const q=await api("pricing/quote","POST",input);
    const current = specs();
    if (Object.keys(input).some(key => current[key] !== input[key])) return "Specifications changed. Recalculate the price.";
    el("quote-total").textContent = money(q.totalCentavos);
    el("breakdown").textContent="("+money(q.paperRateCentavos)+" × "+selection.pages+" pages + "+money(q.bindingRateCentavos)+" binding) × "+input.copies+" copies";
    return "Price ready.";
});
form.onsubmit=e=>{e.preventDefault();act(async()=>{
    const data=new FormData(form);
    const file=form.elements.document.files[0];
    if (file && (!file.size || file.size>5000000 || !/\.pdf$/i.test(file.name))) throw Error("Select a nonempty PDF up to 5 MB.");
    if (!file) data.delete("document");
    await api(editing?"orders/"+editing:"orders",editing?"PUT":"POST",data);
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
        const details=document.createElement("p");
        details.textContent=printDetails(o);
        card.append(heading,details,summary,actions); history.append(card);
        if (o.hasDocument) {
            const link=document.createElement("a");
            link.href="/api/"+path+"/document"; link.textContent="Open PDF"; link.target="_blank"; link.rel="noopener";
            actions.append(link);
        } else {
            summary.append(" · No PDF on file.");
        }
        function action(label,fn){
            const button=document.createElement("button");button.textContent=label;
            if (!label.toLowerCase().includes("checkout") || label==="Cancel checkout") button.className="outline";
            button.onclick=()=>act(fn);actions.append(button);
        }
        if(o.status!=="awaiting_payment") continue;
        if(!["pending","paid"].includes(o.paymentStatus)){
            action("Edit",()=>{editing=o.id;form.reset();
                for(const name of ["paperSize","colorMode","totalPages","copies","bindingType"]) form.elements[name].value=o[name];
                form.elements.pageMode.value=o.pageRange ? "custom" : "all";
                form.elements.pageRange.value=o.pageRange ?? "";
                form.elements.document.required=false;
                el("document-note").textContent=o.hasDocument?"Current PDF: "+o.filename+". Leave the picker empty to keep it.":"No PDF on file. Attach one before checkout.";
                clearQuote();el("save").textContent="Save changes";el("stop-edit").hidden=false;form.elements.document.focus();return "Editing "+o.filename;});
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
        if (o.hasDocument || o.paymentStatus==="pending") action(o.paymentStatus==="pending"?"Resume checkout":"Start test checkout",async()=>{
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
