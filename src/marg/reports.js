import {replay} from './engine.js'
import {money,fixed,multiply} from './money.js'
export const reportNames=['Cash & Bank Book','All Ledgers','Estimate Ledger','Debtors Ledgers','Creditors Ledgers','Sale Register','Purchase Register','Duties & Taxes','Outstandings','Stock Status','Stock & Sales Analysis','Re-Order','Daily Analysis','Trial Balance','Profit & Loss','Balance Sheet','Dispatch Summary','Bill Tagging','G.P. SALE']
const system={cash:['Cash','Asset'],bank:['Bank','Asset'],inventory:['Inventory','Asset'],sales:['Sales','Income'],cogs:['Cost of goods sold','Expense'],rounding:['Round off','Expense'],'purchase-variance':['Purchase variance','Expense'],'opening-equity':['Opening balance equity','Equity'],'goods-dispatched':['Goods dispatched, unbilled','Asset'],'goods-received':['Goods received, unbilled','Liability']}
for(const tax of ['cgst','sgst','igst']){system['input-'+tax]=['Input '+tax.toUpperCase(),'Asset'];system['output-'+tax]=['Output '+tax.toUpperCase(),'Liability']}
export function accounts(books,companyId){return [...Object.entries(system).map(([id,[name,kind]])=>({id,name,kind})),...books.parties.filter(p=>p.companyId===companyId).map(p=>({...p,kind:p.kind==='Debtor'?'Asset':p.kind==='Creditor'?'Liability':p.kind==='Cash'||p.kind==='Bank'?'Asset':p.kind}))]}
export function openingEntries(books,companyId){const entries=books.parties.filter(p=>p.companyId===companyId).map(p=>({account:p.id,debit:Math.max(p.openingPaise||0,0),credit:Math.max(-(p.openingPaise||0),0)}));const inventory=books.items.filter(p=>p.companyId===companyId).reduce((n,p)=>n+multiply(p.openingQtyMilli||0,p.costPaise||0,1000),0);entries.push({account:'inventory',debit:inventory,credit:0});const net=entries.reduce((n,e)=>n+e.debit-e.credit,0);entries.push({account:'opening-equity',debit:Math.max(-net,0),credit:Math.max(net,0)});return entries}
export function balances(books,companyId,to){const result={};for(const e of [...openingEntries(books,companyId),...books.documents.filter(d=>d.companyId===companyId&&d.date<=to).flatMap(d=>d.entries||[])])result[e.account]=(result[e.account]||0)+e.debit-e.credit;return result}
export function ageing(books,companyId,to){return books.parties.filter(p=>p.companyId===companyId&&['Debtor','Creditor'].includes(p.kind)).map(p=>{const sign=p.kind==='Debtor'?1:-1;let credits=0;const charges=[];const opening=(p.openingPaise||0)*sign;if(opening>0)charges.push({date:'1900-01-01',amount:opening});else credits-=opening;for(const d of books.documents.filter(d=>d.companyId===companyId&&d.date<=to).sort((a,b)=>a.date.localeCompare(b.date))){const value=(d.entries||[]).filter(e=>e.account===p.id).reduce((n,e)=>n+(e.debit-e.credit)*sign,0);if(value>0)charges.push({date:d.date,amount:value});else credits-=value}const buckets=[0,0,0,0];for(const c of charges){const used=Math.min(credits,c.amount);credits-=used;const due=c.amount-used,days=Math.floor((new Date(to+'T12:00:00Z')-new Date(c.date+'T12:00:00Z'))/86400000);buckets[days<=30?0:days<=60?1:days<=90?2:3]+=due}return [p.name,p.kind,...buckets.map(money),money(credits),money(buckets.reduce((a,b)=>a+b,0)-credits)]})}
export function estimateLedgerData(books,companyId,from,to,partyId='',includePayments=true){
 const parties=books.parties.filter(p=>p.companyId===companyId&&(!partyId||p.id===partyId))
 const cashTypes=new Set(['Receipt','Payment','Voucher Entry','Single Entry','Cheques/Cash','P.D. Cheques/Cash','Bill-Adjustments'])
 const sorted=[...books.documents].filter(d=>d.companyId===companyId&&d.date<=to).sort((a,b)=>a.date.localeCompare(b.date)||(a.created||'').localeCompare(b.created||''))
 const rows=[]
 let totalSales=0,totalReturns=0,totalDebit=0,totalCredit=0,totalClosing=0
 for(const p of parties){
  let opening=p.openingPaise||0
  const periodDocs=[]
  for(const d of sorted){
   const isQuote=d.type==='Quotations/Estimates'&&d.partyId===p.id
   const isCash=includePayments&&cashTypes.has(d.type)&&(d.entries||[]).some(e=>e.account===p.id)
   if(!isQuote&&!isCash)continue
   if(d.date<from){
    if(isQuote)opening+=(d.total||0)
    else for(const e of d.entries||[])if(e.account===p.id)opening+=e.debit-e.credit
   }else{
    periodDocs.push({d,isQuote})
   }
  }
  if(!partyId&&!opening&&!periodDocs.length)continue
  let running=opening
  rows.push([from,'Opening',p.name,'Opening Balance','','',money(running)])
  for(const {d,isQuote} of periodDocs){
   if(isQuote){
    const amt=d.total||0
    const debit=Math.max(amt,0),credit=Math.max(-amt,0)
    const salePart=d.salesTotal??d.total??0,retPart=d.returnsTotal||0
    if(salePart>0)totalSales+=salePart
    if(retPart>0)totalReturns+=retPart
    totalDebit+=debit;totalCredit+=credit
    running+=amt
    const note=retPart>0?(salePart>0?`Estimate (Sale ${money(salePart)} − Ret ${money(retPart)})`:'Estimate Return'):'Estimate'
    rows.push([d.date,d.number,p.name,`${note}${d.convertedTo?' [Converted]':''}`,money(debit),money(credit),money(running)])
   }else{
    for(const e of d.entries||[]){
     if(e.account!==p.id)continue
     totalDebit+=e.debit;totalCredit+=e.credit
     running+=e.debit-e.credit
     rows.push([d.date,d.number,p.name,d.type,money(e.debit),money(e.credit),money(running)])
    }
   }
  }
  totalClosing+=running
  rows.push([to,'Closing',p.name,'Closing Balance','','',money(running)])
 }
 return {columns:['Date','Reference','Party','Particulars','Debit ₹','Credit ₹','Balance (Dr+) ₹'],rows,summary:{totalSales,totalReturns,totalDebit,totalCredit,closing:totalClosing}}
}
export function makeReport(books,name,from,to,account='',options={}){
 const companyId=books.settings.companyId,docs=books.documents.filter(d=>d.companyId===companyId&&d.date>=from&&d.date<=to),acc=accounts(books,companyId)
 if(name==='Estimate Ledger'){const res=estimateLedgerData(books,companyId,from,to,account,options.includePayments!==false);return {columns:res.columns,rows:res.rows,summary:res.summary}}
 if(name==='Outstandings')return {columns:['Party','Group','0–30 days','31–60 days','61–90 days','90+ days','Advance','Net outstanding'],rows:ageing(books,companyId,to)}
 if(['Stock Status','Stock & Sales Analysis','Re-Order'].includes(name)){
 const stock=replay({...books,documents:books.documents.filter(d=>d.date<=to)}).stock[companyId]
 return {columns:['Code','Item','Batch','Expiry','Stock qty','Value ₹','Net sold qty','Re-order qty'],rows:books.items.filter(i=>i.companyId===companyId&&(name!=='Re-Order'||stock[i.id].qty<=(i.reorderMilli||0))).map(i=>[i.code,i.name,i.batch,i.expiry,fixed(stock[i.id].qty,3),money(stock[i.id].value),fixed(docs.filter(d=>['Sale Bill','Sale Return'].includes(d.type)).flatMap(d=>d.lines.map(l=>({...l,sign:d.type==='Sale Return'?-1:1}))).filter(l=>l.itemId===i.id).reduce((n,l)=>n+l.qtyMilli*l.sign,0),3),fixed(i.reorderMilli||0,3)])}
 }
 if(['Trial Balance','Balance Sheet','Profit & Loss'].includes(name)){
 const closing=balances(books,companyId,to),income=acc.filter(a=>['Income','Expense'].includes(a.kind));const allProfit=-income.reduce((n,a)=>n+(closing[a.id]||0),0)
 if(name==='Trial Balance'){const rows=acc.map(a=>[a.name,money(Math.max(closing[a.id]||0,0)),money(Math.max(-(closing[a.id]||0),0))]);rows.push(['TOTAL',money(Object.values(closing).reduce((n,v)=>n+Math.max(v,0),0)),money(Object.values(closing).reduce((n,v)=>n+Math.max(-v,0),0))]);return {columns:['Account','Debit ₹','Credit ₹'],rows}}
 if(name==='Balance Sheet'){const rows=acc.filter(a=>!['Income','Expense'].includes(a.kind)).map(a=>[a.name,a.kind,money((closing[a.id]||0)*(a.kind==='Asset'?1:-1))]);rows.push(['Retained profit / (loss)','Equity',money(allProfit)]);const assets=acc.filter(a=>a.kind==='Asset').reduce((n,a)=>n+(closing[a.id]||0),0),liabilities=-acc.filter(a=>['Liability','Equity'].includes(a.kind)).reduce((n,a)=>n+(closing[a.id]||0),0)+allProfit;rows.push(['Total assets','',money(assets)],['Liabilities + equity','',money(liabilities)],['Difference (must be zero)','',money(assets-liabilities)]);return {columns:['Account','Classification','Amount ₹'],rows}}
 const movement={};for(const e of docs.flatMap(d=>d.entries||[]))movement[e.account]=(movement[e.account]||0)+e.debit-e.credit;const rows=income.map(a=>[a.name,a.kind,money((movement[a.id]||0)*(a.kind==='Income'?-1:1))]);rows.push(['Net profit / (loss)','',money(-income.reduce((n,a)=>n+(movement[a.id]||0),0))]);return {columns:['Account','Classification','Amount ₹'],rows}
 }
 if(['All Ledgers','Debtors Ledgers','Creditors Ledgers','Cash & Bank Book','Duties & Taxes'].includes(name)){
 const allowed=acc.filter(a=>(!account||a.id===account)&&(name==='Cash & Bank Book'?['cash','bank'].includes(a.id)||['Cash','Bank'].includes(books.parties.find(p=>p.id===a.id)?.kind):name==='Duties & Taxes'?a.id.startsWith('input-')||a.id.startsWith('output-'):name==='Debtors Ledgers'?books.parties.find(p=>p.id===a.id)?.kind==='Debtor':name==='Creditors Ledgers'?books.parties.find(p=>p.id===a.id)?.kind==='Creditor':true));const prior=balances(books,companyId,previousDay(from));const rows=[]
 for(const a of allowed){let running=prior[a.id]||0;rows.push([from,'Opening',a.name,'','',money(running)]);for(const d of docs)for(const e of d.entries||[])if(e.account===a.id){running+=e.debit-e.credit;rows.push([d.date,d.number,a.name,money(e.debit),money(e.credit),money(running)])}rows.push([to,'Closing',a.name,'','',money(running)])}return {columns:['Date','Reference','Account','Debit ₹','Credit ₹','Balance (Dr+) ₹'],rows}
 }
 const filtered=docs.filter(d=>name==='Sale Register'?['Sale Bill','Sale Return'].includes(d.type):name==='Purchase Register'?['Purchase Bill','Purchase Return'].includes(d.type):name==='Dispatch Summary'?['Challan','Counter Challan','Purchase Challan'].includes(d.type):name==='G.P. SALE'?['Sale Bill','Sale Return'].includes(d.type):name==='Bill Tagging'?d.type==='Sale Bill':d.type!=='Quotations/Estimates')
 if(name==='G.P. SALE')return {columns:['Date','Bill','Sales ₹','Cost ₹','Gross profit ₹'],rows:filtered.map(d=>{const sign=d.type==='Sale Return'?-1:1,cost=d.lines.reduce((n,l)=>n+l.cost,0);return [d.date,d.number,money(d.net*sign),money(cost*sign),money((d.net-cost)*sign)]})}
 return {columns:['Date','Number','Type','Party / Narration','Taxable ₹','CGST ₹','SGST ₹','IGST ₹','Total ₹'],rows:filtered.map(d=>{const sign=d.type.endsWith('Return')?-1:1;return [d.date,d.number,d.type,books.parties.find(p=>p.id===d.partyId)?.name||d.narration||'',...['net','cgst','sgst','igst','total'].map(k=>money((d[k]||0)*sign))]})}
}
function previousDay(s){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10)}
export function lastSuppliedRates(books,{companyId,partyId,itemId,docType='Quotations/Estimates',excludeDocId='',includeReturns=false,limit=4}={}){
 if(!books||!companyId||!partyId||!itemId)return []
 const allowed=docType.startsWith('Purchase')?new Set(['Purchase Bill','Purchase Challan']):new Set(['Quotations/Estimates','Sale Bill','Challan','Counter Challan'])
 const matches=[]
 const docs=(books.documents||[]).filter(d=>d.companyId===companyId&&d.partyId===partyId&&d.id!==excludeDocId&&allowed.has(d.type))
 docs.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.created||'').localeCompare(a.created||''))
 for(const d of docs){
  const sources=[{list:d.lines||[],kind:'Supplied'}]
  if(includeReturns)sources.push({list:d.returnLines||[],kind:'Return'})
  for(const {list,kind} of sources){
   for(const l of list){
    if(l.itemId!==itemId)continue
    const qtyNum=Number(l.qty)||(l.qtyMilli||0)/1000
    const ratePaise=l.ratePaise!==undefined?l.ratePaise:Math.round((Number(l.rate)||0)*100)
    const mrpPaise=l.mrpPaise!==undefined?l.mrpPaise:(l.mrp!==undefined&&l.mrp!==''?Math.round(Number(l.mrp)*100):0)
    const disc=l.disc||'0'
    const netRatePaise=l.total!==undefined&&qtyNum>0?Math.round(l.total/qtyNum):Math.round(ratePaise*(1-(Number(disc)||0)/100))
    matches.push({docId:d.id,date:d.date,number:d.number,type:d.type,kind,qty:l.qty||String(qtyNum),mrpPaise,ratePaise,disc,netRatePaise})
    if(matches.length>=limit)return matches
   }
  }
 }
 return matches
}
