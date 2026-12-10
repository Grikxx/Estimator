import {decimal,validDate} from './money.js'
export const masterTypes={Companies:'companies',Parties:'parties',Items:'items',Groups:'groups'}
export const schemas={
 companies:[['name','Company name'],['address','Address'],['state','State code'],['gstin','GSTIN']],
 parties:[['name','Account name'],['kind','Group',['Debtor','Creditor','Cash','Bank','Expense','Income','Asset','Liability','Equity']],['gstin','GSTIN'],['state','State code'],['address','Address'],['phone','Phone'],['opening','Opening balance (₹; debit +, credit −)']],
 items:[['code','Code'],['name','Item name'],['hsn','HSN'],['tax','GST %',['0','5','12','18','28','40']],['mrp','MRP ₹'],['batch','Batch'],['expiry','Expiry','date'],['pack','Pack'],['rate','Sale rate ₹'],['cost','Purchase rate ₹'],['openingQty','Opening quantity'],['reorder','Re-order quantity']],
 groups:[['name','Group name'],['kind','Nature',['Debtor','Creditor','Expense','Income','Asset','Liability','Equity']]]
}
export function validateMaster(type,row,books){
 if(!row.name?.trim())throw Error('Name is required')
 if(books[type].some(x=>x.id!==row.id&&(type==='companies'||type==='groups'||x.companyId===row.companyId)&&(type==='items'?x.code===row.code&&x.batch===row.batch:(x.name||'').toLowerCase()===row.name.toLowerCase())))throw Error('Duplicate master record')
 if(['companies','parties'].includes(type)){
 if(!/^(0[1-9]|[12]\d|3[0-8]|97)$/.test(row.state))throw Error('Enter valid two-digit Indian state code')
 if(row.gstin&&!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(row.gstin))throw Error('Invalid GSTIN format')
 if(row.gstin&&row.gstin.slice(0,2)!==row.state)throw Error('GSTIN and state must match')
 }
 if(type==='parties')row.openingPaise=decimal(row.opening||'0')
 if(type==='items'){
 if(!row.code||!row.batch||!/^\d{4,8}$/.test(row.hsn)||!row.expiry)throw Error('Code, batch, expiry and HSN (4–8 digits) required')
 validDate(row.expiry)
 const tax=decimal(row.tax||'0');if(tax<0||tax>10000)throw Error('GST must be between 0 and 100 percent')
 for(const k of ['rate','cost','mrp']){row[k+'Paise']=decimal(row[k]||'0');if(row[k+'Paise']<0)throw Error('Rates cannot be negative')}
 for(const k of ['openingQty','reorder']){row[k+'Milli']=decimal(row[k]||'0',3);if(row[k+'Milli']<0)throw Error('Quantity cannot be negative')}
 }
 return row
}
export function referenced(books,type,id){
 if(type==='companies')return books.settings.companyId===id||books.documents.some(d=>d.companyId===id)||books.items.some(d=>d.companyId===id)||books.parties.some(d=>d.companyId===id)
 if(type==='groups')return books.parties.some(p=>p.groupId===id)
 return books.documents.some(d=>d.partyId===id||[...(d.lines||[]),...(d.returnLines||[])].some(l=>l.itemId===id)||d.entries?.some(e=>e.account===id))
}
