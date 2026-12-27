import {calculate,integer,multiply,decimal,validDate} from './money.js'
import {quotationTotals} from './quotation.js'
import {financialYear} from './store.js'
export const tradeTypes=['Sale Bill','Purchase Bill','Challan','Purchase Challan','Sale Return','Purchase Return','Counter Challan']
export const cashTypes=['Receipt','Payment','Voucher Entry','Single Entry','Cheques/Cash','P.D. Cheques/Cash','Bill-Adjustments']
export const quoteType='Quotations/Estimates'
const outgoing=['Sale Bill','Challan','Counter Challan','Purchase Return']
export function openingStock(books,companyId){return Object.fromEntries(books.items.filter(i=>i.companyId===companyId).map(i=>[i.id,{qty:i.openingQtyMilli||0,value:multiply(i.openingQtyMilli||0,i.costPaise||0,1000)}]))}
export function replay(books){
 const stock={},docs=[],returned={},returnedValue={}
 for(const c of books.companies)stock[c.id]=openingStock(books,c.id)
 for(const raw of [...books.documents].sort((a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created))){
 const d={...raw,entries:[]};validDate(d.date)
 const company=books.companies.find(c=>c.id===d.companyId);if(!company)throw Error('Company not found')
 const entry=(account,debit=0,credit=0)=>{integer(debit);integer(credit);if(debit<0||credit<0)throw Error('Negative ledger amount');if(debit||credit)d.entries.push({account,debit,credit})}
 if(d.type===quoteType){docs.push(d);continue}
 const party=books.parties.find(p=>p.id===d.partyId&&p.companyId===d.companyId)
 if(cashTypes.includes(d.type)){
 const amount=decimal(d.amount||'0');if(amount<=0)throw Error('Amount must be positive')
 const accountIds=new Set(['cash','bank',...books.parties.filter(p=>p.companyId===d.companyId).map(p=>p.id)])
 if(!accountIds.has(d.debit)||!accountIds.has(d.credit)||d.debit===d.credit)throw Error('Choose different valid debit and credit accounts')
 if(d.type==='P.D. Cheques/Cash'){validDate(d.dueDate||d.date);if(d.dueDate<d.date)throw Error('Cheque due date precedes entry date');if(d.status!=='cleared'){docs.push(d);continue}if(d.date<d.dueDate)throw Error('Post cheque on or after due date')}
 entry(d.debit,amount);entry(d.credit,0,amount);d.total=amount
 }else{
 if(!party)throw Error('Select a party in this company')
 if(!d.lines?.length)throw Error('Add at least one item')
 const totals=calculate(d.lines,(d.partyState||party.state)!==(d.companyState||company.state));Object.assign(d,totals)
 if(!tradeTypes.includes(d.type))throw Error('Unknown transaction type')
 const isReturn=d.type.endsWith('Return'),purchase=['Purchase Bill','Purchase Return'].includes(d.type),challan=['Challan','Counter Challan','Purchase Challan'].includes(d.type)
 const source=isReturn?docs.find(x=>x.id===d.sourceId&&x.companyId===d.companyId&&x.partyId===d.partyId&&x.type===(purchase?'Purchase Bill':'Sale Bill')):null
 if(isReturn&&!source&&(purchase||d.sourceId))throw Error('Select a valid original bill for this return')
 let cost=0
 for(const line of d.lines){
 const item=books.items.find(i=>i.id===line.itemId&&i.companyId===d.companyId);if(!item)throw Error('Select a valid item')
 if(['Sale Bill','Challan','Counter Challan'].includes(d.type)&&item.expiry&&item.expiry<d.date)throw Error(`Expired batch: ${item.name} / ${item.batch}`)
 const s=stock[d.companyId][item.id],qty=line.qtyMilli
 if(isReturn&&source){const originals=source.lines.filter(l=>l.itemId===item.id);if(!originals.length)throw Error('Item is not on original bill');if(originals.some(l=>decimal(l.tax)!==decimal(line.tax)||decimal(l.disc)!==decimal(line.disc)))throw Error('Return must use original discount and tax');const originalQty=originals.reduce((n,l)=>n+l.qtyMilli,0);const key=source.id+':'+item.id;returned[key]=(returned[key]||0)+qty;returnedValue[key]=(returnedValue[key]||0)+line.total;if(returnedValue[key]>originals.reduce((n,l)=>n+l.total,0))throw Error('Return exceeds original bill value');if(returned[key]>originalQty)throw Error('Return exceeds original bill quantity');if(line.ratePaise>Math.max(...originals.map(l=>l.ratePaise)))throw Error('Return rate exceeds original bill rate')}
 if(outgoing.includes(d.type)){
 if(s.qty<qty)throw Error(`Insufficient stock: ${item.name} / ${item.batch}`)
 line.cost=qty===s.qty?s.value:multiply(s.value,qty,s.qty);s.qty-=qty;s.value-=line.cost;cost+=line.cost
 }else{
 line.cost=d.type==='Sale Return'?(source?multiply(source.lines.filter(l=>l.itemId===item.id).reduce((n,l)=>n+l.cost,0),qty,source.lines.filter(l=>l.itemId===item.id).reduce((n,l)=>n+l.qtyMilli,0)):multiply(item.costPaise||0,qty,1000)):line.net
 s.qty=integer(s.qty+qty);s.value=integer(s.value+line.cost);cost+=line.cost
 }
 }
 if(challan){if(d.type==='Purchase Challan'){entry('inventory',cost);entry('goods-received',0,cost)}else{entry('goods-dispatched',cost);entry('inventory',0,cost)}}
 else{
 const reverse=isReturn,post=(account,amount,debit)=>{if(amount<0){amount=-amount;debit=!debit}if(reverse)debit=!debit;entry(account,debit?amount:0,debit?0:amount)}
 post(party.id,d.total,!purchase);post(purchase?'inventory':'sales',d.net,purchase)
 for(const tax of ['cgst','sgst','igst'])post(`${purchase?'input':'output'}-${tax}`,d[tax],purchase)
 post('rounding',d.rounding,purchase)
 if(!purchase){post('cogs',cost,true);post('inventory',cost,false)}
 if(purchase&&isReturn&&cost!==d.net){entry('inventory',Math.max(d.net-cost,0),Math.max(cost-d.net,0));entry('purchase-variance',Math.max(cost-d.net,0),Math.max(d.net-cost,0))}
 }
 }
 if(d.entries.reduce((n,e)=>n+e.debit-e.credit,0)!==0)throw Error('Unbalanced journal')
 docs.push(d)
 }
 return {...books,documents:docs,stock}
}
export function nextDocumentNumber(books,type,date){
 const companyId=books.settings.companyId
 let fy=books.settings.fy
 if(date&&/^\d{4}-\d{2}-\d{2}$/.test(date)){try{validDate(date);fy=financialYear(date)}catch{/* keep active fy */}}
 const prefix=type===quoteType?'EST':type.split(' ').map(x=>x[0]).join('')
 const max=Math.max(0,...books.documents.filter(d=>d.companyId===companyId&&d.type===type&&financialYear(d.date)===fy).map(d=>Number(d.number?.split('/').at(-1))||0))
 return `${prefix}/${fy}/${String(1+max).padStart(4,'0')}`
}
export function saveDocument(books,draft){
 const companyId=books.settings.companyId,date=validDate(draft.date)
 if(financialYear(date)!==books.settings.fy)throw Error('Date is outside selected financial year')
 const previous=books.documents.find(d=>d.id===draft.id)
 if(previous?.convertedTo)throw Error('Converted quotation is locked')
 const number=previous?.number||nextDocumentNumber(books,draft.type,date)
 const d={...draft,partyState:books.parties.find(p=>p.id===draft.partyId)?.state,companyState:books.companies.find(c=>c.id===companyId)?.state,id:draft.id||crypto.randomUUID(),companyId,number,created:previous?.created||new Date().toISOString()}
 if(previous&&previous.partyId===d.partyId){d.partyState=previous.partyState||d.partyState;d.companyState=previous.companyState||d.companyState}
 if(d.type.endsWith('Return')){const source=books.documents.find(x=>x.id===d.sourceId);if(source){d.partyState=source.partyState||d.partyState;d.companyState=source.companyState||d.companyState}}
 if(d.type===quoteType){validDate(d.validUntil);if(d.validUntil<d.date)throw Error('Validity must not precede quotation date');const party=books.parties.find(p=>p.id===d.partyId&&p.companyId===companyId);if(!party)throw Error('Select party');if(!d.lines?.length&&!d.returnLines?.length)throw Error('Add sale or return items');for(const l of [...d.lines,...(d.returnLines||[])])if(!books.items.some(i=>i.id===l.itemId&&i.companyId===companyId))throw Error('Select item');delete d.returnSourceId;Object.assign(d,quotationTotals(d.lines,d.returnLines||[],d.partyState!==d.companyState))}
 return replay({...books,documents:[...books.documents.filter(x=>x.id!==d.id),d]})
}
export function deleteDocument(books,id){const d=books.documents.find(x=>x.id===id);if(d.convertedTo||books.documents.some(x=>x.sourceId===id||x.returnSourceId===id||x.convertedTo===id||x.convertedReturnId===id))throw Error('Document is linked and cannot be deleted');return replay({...books,documents:books.documents.filter(x=>x.id!==id)})}

export function convertQuote(books,id,date){
 const quote=books.documents.find(d=>d.id===id&&d.type===quoteType&&d.companyId===books.settings.companyId)
 if(!quote||quote.convertedTo)throw Error('Quotation is missing or already converted')
 if(quote.status!=='accepted')throw Error('Accept the quotation before converting')
 if(date<quote.date||date>quote.validUntil)throw Error('Bill date must be within quotation validity')
 let next=books,returnId
 if(quote.returnLines?.length){next=saveDocument(next,{type:'Sale Return',date,partyId:quote.partyId,quoteId:id,lines:quote.returnLines,narration:`Return against estimate ${quote.number}`,status:'posted'});returnId=next.documents.find(d=>d.quoteId===id).id}
 let billId
 if(quote.lines.length){next=saveDocument(next,{...quote,id:undefined,number:undefined,created:undefined,returnLines:[],returnSourceId:undefined,type:'Sale Bill',sourceId:id,date,status:'posted'});billId=next.documents.find(d=>d.sourceId===id&&d.type==='Sale Bill').id}
 return {...next,documents:next.documents.map(d=>d.id===id?{...d,convertedTo:billId||returnId,convertedReturnId:returnId}:d)}
}
