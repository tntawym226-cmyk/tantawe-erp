/* ============================================================
   What an item costs.
   One place owns the number: the weighted average of what was actually
   paid for the stock on hand. A purchase moves the average, a sale does
   not, and a sales return comes back at the average it left at. Every
   screen that needs a cost asks itemCost(); none of them keeps its own.
   ============================================================ */
function itemCost(name){
  const it=(db.items||[]).find(x=>x.name===name);
  if(!it)return 0;
  const c=+it.cost||0;
  return Math.round(c*10000)/10000;
}
/* stock coming in at a known price: (old value + new value) / (old qty + new qty) */
function itemCostIn(name,qty,unitPrice){
  const it=(db.items||[]).find(x=>x.name===name);
  if(!it)return 0;
  const q=Math.abs(+qty||0), p=+unitPrice||0;
  if(!(q>0)||!(p>0))return itemCost(name);
  const have=Math.max(0,+it.qty||0);
  const avg=+it.cost||0;
  const next=(have>0)?((have*avg)+(q*p))/(have+q):p;
  it.cost=Math.round(next*10000)/10000;
  return it.cost;
}
/* a document line's net unit price: the list price less its line discount */
function lineUnitPrice(l){
  const p=+l.price||0, d=+l.disc||0;
  return Math.round(p*(1-(d>100?100:d)/100)*10000)/10000;
}
