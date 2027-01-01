import test from 'node:test'
import assert from 'node:assert/strict'
import {decimal,money,calculate,multiply,validDate} from '../../src/marg/money.js'
import {saveDocument,convertQuote,quoteType,deleteDocument,replay,nextDocumentNumber} from '../../src/marg/engine.js'
import {initial} from '../../src/marg/store.js'
test('paise parsing, Indian format and signed rounding',()=>{assert.equal(decimal('123456.09'),12345609);assert.equal(money(12345609),'1,23,456.09');assert.equal(multiply(-1,1,2),-1);assert.throws(()=>decimal('1.001'));assert.throws(()=>decimal('1e4'));assert.throws(()=>decimal('9999999999999999999'));assert.throws(()=>validDate('2026-02-30'))})
test('discount, intrastate split, interstate and round off',()=>{const l=[{qty:'3',rate:'100.01',disc:'10',tax:'18'}];const a=calculate(l,false,false);assert.equal(a.net,27003);assert.equal(a.cgst+a.sgst,4861);assert.equal(a.total,31864);assert.equal(calculate(l,true).total,31900);assert.equal(calculate(l,true).igst,4861);assert.equal(calculate(l,true).rounding,36);assert.throws(()=>calculate([{qty:'-1',rate:'2'}]))})
function fixture(){const b=initial();b.settings.fy='2026-2027';b.parties=[{id:'p',companyId:'company-1',name:'Existing Client',state:'27'}];b.items=[{id:'i',companyId:'company-1',name:'Drug',batch:'B',expiry:'2027-01-01',openingQtyMilli:10000,costPaise:5000}];return b}
const bill={type:'Sale Bill',date:'2026-12-01',partyId:'p',lines:[{itemId:'i',qty:'2',rate:'100',disc:'0',tax:'12'}]}
test('balanced sales, stock, expiry, negative stock and FY rejection',()=>{const b=saveDocument(fixture(),bill),d=b.documents[0];assert.equal(b.stock['company-1'].i.qty,8000);assert.equal(d.entries.reduce((n,e)=>n+e.debit-e.credit,0),0);assert.equal(d.entries.find(e=>e.account==='cogs').debit,10000);assert.throws(()=>saveDocument(b,{...bill,lines:[{...bill.lines[0],qty:'99'}]}),/Insufficient/);assert.throws(()=>saveDocument(b,{...bill,date:'2027-02-01'}),/Expired/);assert.throws(()=>saveDocument(b,{...bill,date:'2025-01-01'}),/financial year/)})
test('returns cannot exceed original quantities and reverse cost',()=>{let b=saveDocument(fixture(),bill);b=saveDocument(b,{...bill,type:'Sale Return',sourceId:b.documents[0].id,date:'2026-12-02'});assert.equal(b.stock['company-1'].i.qty,10000);assert.throws(()=>saveDocument(b,{...bill,type:'Sale Return',sourceId:b.documents[0].id,date:'2026-12-03'}),/exceeds/)})

test('quotes do not post; conversion posts once and is atomic on stock failure',()=>{let b=saveDocument(fixture(),{...bill,type:quoteType,validUntil:'2026-12-31',status:'accepted'});assert.equal(b.stock['company-1'].i.qty,10000);assert.deepEqual(b.documents[0].entries,[]);const id=b.documents[0].id;b=convertQuote(b,id,'2026-12-02');assert.equal(b.stock['company-1'].i.qty,8000);assert.throws(()=>convertQuote(b,id,'2026-12-02'),/already/);const c=saveDocument(fixture(),{...bill,type:quoteType,validUntil:'2026-12-31',status:'accepted',lines:[{...bill.lines[0],qty:'11'}]});assert.throws(()=>convertQuote(c,c.documents[0].id,'2026-12-02'),/Insufficient/);assert.equal(c.documents.length,1);assert.equal(c.documents[0].convertedTo,undefined)})

import {makeReport,balances,ageing,lastSuppliedRates} from '../../src/marg/reports.js'
test('trial balance, balance sheet, P&L and FIFO ageing reconcile',()=>{let b=fixture();b.parties[0]={...b.parties[0],name:'Customer',kind:'Debtor',openingPaise:10000};b=saveDocument(b,bill);b=saveDocument(b,{type:'Receipt',date:'2026-12-02',amount:'150',debit:'cash',credit:'p'});const bal=balances(b,'company-1','2026-12-31');assert.equal(Object.values(bal).reduce((n,v)=>n+v,0),0);assert.equal(bal.p,17400);const sheet=makeReport(b,'Balance Sheet','2026-04-01','2026-12-31');assert.equal(sheet.rows.at(-1)[2],'0.00');assert.equal(makeReport(b,'Profit & Loss','2026-04-01','2026-12-31').rows.at(-1)[2],'100.00');assert.equal(ageing(b,'company-1','2026-12-31')[0].at(-1),'174.00')})

import {gstSummary} from '../../src/marg/gst.js'
import {csv} from '../../src/marg/export.js'
test('GST excludes estimates and reverses sales returns; CSV escapes fields',()=>{let b=saveDocument(fixture(),bill);b=saveDocument(b,{...bill,type:'Sale Return',sourceId:b.documents[0].id,date:'2026-12-02'});const g=gstSummary(b,'2026-12-01','2026-12-31');assert.equal(g.output.net,0);assert.equal(g.output.cgst,0);assert.equal(g.outward.length,2);assert.equal(csv(['Name'],[['=1+1'],['a,"b']]),'"Name"\r\n"\'=1+1"\r\n"a,""b"')})

import {evaluate,evaluateScientific} from '../../src/marg/calculator.js'
import {carryForwardFy,hasPendingCarryForward} from '../../src/marg/fy.js'
import {validateBackup,mergeBackup} from '../../src/marg/backup.js'
import {validateMaster} from '../../src/marg/masters.js'
test('calculator precedence, signed division, error paths',()=>{assert.equal(evaluate('(100.25 - 0.25) * 2 + 1 / 4'),20025);assert.equal(evaluate('1 / -2'),-50);assert.throws(()=>evaluate('1/0'));assert.throws(()=>evaluate('alert(1)'));assert.throws(()=>evaluate('2+'))})
test('scientific calculator functions, powers, trig and error paths',()=>{assert.equal(evaluateScientific('sqrt(16) + 2^3'),12);assert.ok(Math.abs(evaluateScientific('sin(30)',{deg:true})-0.5)<1e-9);assert.equal(evaluateScientific('5!'),120);assert.equal(evaluateScientific('500 * 18%'),90);assert.equal(evaluateScientific('ans + 10',{ans:25}),35);assert.throws(()=>evaluateScientific('sqrt(-1)'));assert.throws(()=>evaluateScientific('log(0)'))})
test('restore rejects broken schema and orphan data',()=>{assert.throws(()=>validateBackup({version:2}),/version/);const b=fixture();assert.equal(validateBackup(b).stock['company-1'].i.qty,10000);b.users=[{id:'u',name:'User',salt:'salt',hash:'hash'}];assert.equal(validateBackup(b).stock['company-1'].i.qty,10000);b.items[0].companyId='missing';assert.throws(()=>validateBackup(b),/Orphan/)})
test('mergeBackup updates matching records and preserves new local records',()=>{const backup=fixture();backup.parties[0].name='Updated Party';const current=fixture();current.parties.push({id:'p-local',companyId:'company-1',name:'Local Only Party',kind:'Debtor',state:'27',openingPaise:0});current.items.push({id:'i-local',companyId:'company-1',code:'I2',name:'Local Item',hsn:'3004',tax:5,mrpPaise:1000,ratePaise:900,costPaise:600,openingQtyMilli:5000});current.notes='Keep my local notes';const merged=mergeBackup(current,backup);assert.equal(merged.parties.length,2);assert.equal(merged.parties.find(p=>p.id==='p').name,'Updated Party');assert.equal(merged.parties.find(p=>p.id==='p-local').name,'Local Only Party');assert.equal(merged.items.length,2);assert.equal(merged.stock['company-1']['i-local'].qty,5000);assert.equal(merged.notes,'Keep my local notes')})
test('validateMaster allows creating item with only name',()=>{const b=fixture();const item=validateMaster('items',{id:'i2',companyId:'company-1',name:'Minimal Item'},b);assert.equal(item.name,'Minimal Item');assert.equal(item.ratePaise,0);assert.equal(item.openingQtyMilli,0);assert.throws(()=>validateMaster('items',{id:'i3',companyId:'company-1',name:'Minimal Item'},{...b,items:[...b.items,item]}),/Duplicate/)})

test('master state edits do not rewrite historical GST; linked bill deletion blocked',()=>{let b=saveDocument(fixture(),bill);b.parties[0].state='29';b=replay(b);assert.equal(b.documents[0].igst,0);assert.equal(b.documents[0].cgst,1200);let q=saveDocument(fixture(),{...bill,type:quoteType,validUntil:'2026-12-31',status:'accepted'});q=convertQuote(q,q.documents[0].id,'2026-12-02');assert.throws(()=>deleteDocument(q,q.documents.find(d=>d.type==='Sale Bill').id),/linked/)})
test('purchase, purchase return and PD cheque journals balance',()=>{let b=saveDocument(fixture(),{...bill,type:'Purchase Bill'});assert.equal(b.stock['company-1'].i.qty,12000);b=saveDocument(b,{...bill,type:'Purchase Return',sourceId:b.documents[0].id,date:'2026-12-02'});for(const d of b.documents)assert.equal(d.entries.reduce((n,e)=>n+e.debit-e.credit,0),0);b=saveDocument(b,{type:'P.D. Cheques/Cash',date:'2026-12-03',dueDate:'2026-12-10',amount:'10',debit:'cash',credit:'p',status:'draft'});assert.deepEqual(b.documents.at(-1).entries,[]);assert.throws(()=>saveDocument(b,{...b.documents.at(-1),status:'cleared'}),/due date/)})
test('editing a purchase cannot cause downstream negative stock',()=>{let b=fixture();b.items[0].openingQtyMilli=0;b=saveDocument(b,{...bill,type:'Purchase Bill',date:'2026-11-01'});const id=b.documents[0].id;b=saveDocument(b,bill);assert.throws(()=>saveDocument(b,{...b.documents.find(d=>d.id===id),lines:[{...bill.lines[0],qty:'1'}]}),/Insufficient/)})

test('all GST rates, odd paise and mixed lines reconcile deterministically',()=>{for(const tax of ['0','5','12','18','28','40'])for(let n=1;n<=100;n++){const lines=[{qty:String(n),rate:'13.17',disc:'7.25',tax},{qty:'0.125',rate:'3.99',disc:'0',tax}];const local=calculate(lines,false),remote=calculate(lines,true);assert.equal(local.total,remote.total);assert.equal(local.cgst+local.sgst,remote.igst);assert.equal(local.net+local.cgst+local.sgst+local.rounding,local.total);assert.ok(Number.isSafeInteger(local.total));assert.ok(Math.abs(local.rounding)<=50)}})

test('quotation return items deduct totals without posting; conversion posts sale and linked return atomically',()=>{let b=saveDocument(fixture(),bill);const before=b.stock['company-1'].i.qty;b=saveDocument(b,{...bill,type:quoteType,status:'accepted',validUntil:'2026-12-31',date:'2026-12-02',lines:[{...bill.lines[0],qty:'3'}],returnLines:[{...bill.lines[0],qty:'1'}]});const q=b.documents.find(d=>d.type===quoteType);assert.equal(q.salesTotal,33600);assert.equal(q.returnsTotal,11200);assert.equal(q.total,22400);assert.equal(b.stock['company-1'].i.qty,before);b=convertQuote(b,q.id,'2026-12-03');assert.equal(b.stock['company-1'].i.qty,6000);const converted=b.documents.find(d=>d.id===q.id);assert.ok(converted.convertedReturnId);assert.throws(()=>deleteDocument(b,converted.convertedReturnId),/linked/);assert.equal(Object.values(balances(b,'company-1','2026-12-31')).reduce((n,v)=>n+v,0),0)})
test('unlinked return-only estimate converts to credit without an original sale',()=>{let b=fixture();b=saveDocument(b,{...bill,type:quoteType,date:'2026-12-02',status:'accepted',validUntil:'2026-12-31',lines:[],returnLines:[{...bill.lines[0],qty:'3'}]});const q=b.documents.find(d=>d.type===quoteType);assert.equal(q.total,-33600);assert.equal(q.returnSourceId,undefined);b=convertQuote(b,q.id,'2026-12-03');assert.equal(b.stock['company-1'].i.qty,13000);assert.equal(b.stock['company-1'].i.value,65000);const credit=b.documents.find(d=>d.type==='Sale Return');assert.equal(credit.sourceId,undefined);assert.equal(credit.total,33600);assert.ok(b.documents.find(d=>d.id===q.id).convertedTo)})

import {parseCSV,prepareImport,importTemplate} from '../../src/marg/csvImport.js'
test('CSV handles BOM, quoted commas, quotes and multiline fields',()=>{assert.deepEqual(parseCSV('\uFEFFname,address\r\n"City, Medical","Line 1\nLine ""2"""\r\n'),[['name','address'],['City, Medical','Line 1\nLine "2"']]);assert.throws(()=>parseCSV('name\n"Unclosed'),/Unclosed/);assert.throws(()=>parseCSV('name\n"a"bad'),/closing/)})
test('CSV clients preview normalises headers and detects duplicates without mutation',()=>{const b=fixture(),before=JSON.stringify(b);const rows=prepareImport('Client Name,State Code,Opening Balance\nNew Client,27,"1,234.50"\nNew Client,27,0','parties',b);assert.equal(rows[0].record.openingPaise,123450);assert.equal(rows[0].record.kind,'Debtor');assert.match(rows[1].error,/Duplicate/);assert.equal(JSON.stringify(b),before);assert.throws(()=>prepareImport('name,client name\nA,B','parties',b),/Duplicate mapped/)})
test('CSV product template validates and invalid dates/negative stock fail',()=>{const b=fixture();const good=prepareImport(importTemplate('items'),'items',b);assert.equal(good[0].error,'');assert.equal(good[0].record.expiry,'2027-12-31');assert.equal(good[0].record.ratePaise,9000);const invalid=prepareImport('code,name,hsn,batch,expiry,openingQty\nX,Drug,3004,B,31/02/2027,1\nY,Drug,3004,B,31/12/2027,-1','items',b);assert.ok(invalid.every(r=>r.error));assert.throws(()=>prepareImport('code\nX','items',b),/name/)})
test('financial year carry forward and prior-year edit detection',()=>{
 let b={...initial(),settings:{companyId:'company-1',fy:'2024-2025'},parties:[{id:'p1',companyId:'company-1',name:'Party A',kind:'Debtor',state:'27',openingPaise:0}],items:[{id:'i1',companyId:'company-1',code:'I1',name:'Item 1',batch:'B1',tax:'0',expiry:'2028-01-01',ratePaise:10000,costPaise:6000,openingQtyMilli:10000}]}
 b=saveDocument(b,{type:'Sale Bill',date:'2025-02-15',partyId:'p1',lines:[{itemId:'i1',qty:'2',rate:'100',disc:'0',tax:'0'}]})
 b=carryForwardFy(b,'2024-2025','2025-2026',{switchTo:true})
 assert.equal(b.settings.fy,'2025-2026')
 assert.equal(hasPendingCarryForward(b,'company-1','2025-2026'),null)
 assert.equal(b.fyMeta['company-1']['2025-2026'].openingSnapshot.partyBalances.p1,20000)
 assert.equal(b.fyMeta['company-1']['2025-2026'].openingSnapshot.itemStock.i1.qty,8000)
 b={...b,settings:{...b.settings,fy:'2024-2025'}}
 b=saveDocument(b,{type:'Sale Bill',date:'2025-03-10',partyId:'p1',lines:[{itemId:'i1',qty:'1',rate:'100',disc:'0',tax:'0'}]})
 b={...b,settings:{...b.settings,fy:'2025-2026'}}
 const pending=hasPendingCarryForward(b,'company-1','2025-2026')
 assert.ok(pending&&pending.fromFy==='2024-2025'&&pending.toFy==='2025-2026')
 b=carryForwardFy(b,'2024-2025','2025-2026',{switchTo:false})
 assert.equal(hasPendingCarryForward(b,'company-1','2025-2026'),null)
 assert.equal(b.fyMeta['company-1']['2025-2026'].openingSnapshot.partyBalances.p1,30000)
})

test('auto-series nextDocumentNumber computes next number per type and FY',()=>{
 let b=fixture()
 assert.equal(nextDocumentNumber(b,quoteType,'2026-12-01'),'EST/2026-2027/0001')
 assert.equal(nextDocumentNumber(b,'Sale Bill','2026-12-01'),'SB/2026-2027/0001')
 b=saveDocument(b,{...bill,type:quoteType,date:'2026-12-01',validUntil:'2026-12-31',lines:[{...bill.lines[0],tax:'0'}]})
 assert.equal(nextDocumentNumber(b,quoteType,'2026-12-02'),'EST/2026-2027/0002')
 assert.equal(nextDocumentNumber(b,quoteType,'2025-12-02'),'EST/2025-2026/0001')
 assert.equal(b.documents[0].cgst,0)
 assert.equal(b.documents[0].sgst,0)
 assert.equal(b.documents[0].igst,0)
 assert.equal(b.documents[0].total,20000)
})

test('Estimate Ledger tracks estimates, returns, and optional receipts without posting accounting entries',()=>{
 let b=fixture()
 b.parties[0]={...b.parties[0],name:'Bala Ji Medical',kind:'Debtor',openingPaise:50000}
 b=saveDocument(b,{type:quoteType,date:'2026-12-01',validUntil:'2026-12-31',partyId:'p',lines:[{itemId:'i',qty:'5',rate:'100',disc:'10',tax:'0'}],returnLines:[{itemId:'i',qty:'1',rate:'100',disc:'0',tax:'0'}]})
 b=saveDocument(b,{type:quoteType,date:'2026-12-03',validUntil:'2026-12-31',partyId:'p',lines:[],returnLines:[{itemId:'i',qty:'2',rate:'100',disc:'0',tax:'0'}]})
 b=saveDocument(b,{type:'Receipt',date:'2026-12-04',amount:'200',debit:'cash',credit:'p'})
 // Accounting entries on estimates stay empty
 assert.deepEqual(b.documents.filter(d=>d.type===quoteType).map(d=>d.entries),[[],[]])
 // With payments included: 500 + (450 - 100) - 200 - 200 = 450.00
 const withPay=makeReport(b,'Estimate Ledger','2026-04-01','2027-03-31','p',{includePayments:true})
 assert.equal(withPay.summary.closing,45000)
 assert.equal(withPay.rows.at(-1)[6],'450.00')
 // Without payments: 500 + 350 - 200 = 650.00
 const estOnly=makeReport(b,'Estimate Ledger','2026-04-01','2027-03-31','p',{includePayments:false})
 assert.equal(estOnly.summary.closing,65000)
 assert.equal(estOnly.rows.at(-1)[6],'650.00')
})

test('lastSuppliedRates returns latest 4 supplied entries for the selected party and item',()=>{
 let b=fixture()
 b.parties.push({id:'p2',companyId:'company-1',name:'Other Party',state:'27'})
 for(let day=1;day<=5;day++){
  b=saveDocument(b,{type:quoteType,date:`2026-12-0${day}`,validUntil:'2026-12-31',partyId:'p',lines:[{itemId:'i',qty:String(day),rate:String(100+day),disc:'0',mrp:'150',tax:'0'}]})
 }
 // Different party should be excluded
 b=saveDocument(b,{type:quoteType,date:'2026-12-09',validUntil:'2026-12-31',partyId:'p2',lines:[{itemId:'i',qty:'1',rate:'999',disc:'0',mrp:'999',tax:'0'}]})
 const rates=lastSuppliedRates(b,{companyId:'company-1',partyId:'p',itemId:'i',docType:quoteType,limit:4})
 assert.equal(rates.length,4)
 assert.deepEqual(rates.map(r=>r.date),['2026-12-05','2026-12-04','2026-12-03','2026-12-02'])
 assert.deepEqual(rates.map(r=>r.ratePaise),[10500,10400,10300,10200])
 // Excluding current doc skips it
 const currentId=b.documents.find(d=>d.date==='2026-12-05').id
 const excl=lastSuppliedRates(b,{companyId:'company-1',partyId:'p',itemId:'i',docType:quoteType,excludeDocId:currentId,limit:4})
 assert.equal(excl[0].date,'2026-12-04')
 assert.equal(excl.length,4)
})
