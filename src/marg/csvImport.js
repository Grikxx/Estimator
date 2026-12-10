import {validateMaster} from './masters.js'
import {decimal,validDate} from './money.js'
import {csv} from './export.js'
export function parseCSV(text){
 text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false,closed=false
 function cell(){row.push(field);field='';closed=false}
 function line(){cell();if(row.some(v=>v.trim()))rows.push(row);row=[]}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
 if(c==='"'){if(field||closed)throw Error('Unexpected quote in CSV');quoted=true}else if(c===',')cell();else if(c==='\n'||c==='\r'){line();if(c==='\r'&&text[i+1]==='\n')i++}else if(closed){if(!/\s/.test(c))throw Error('Text after closing CSV quote')}else field+=c
 }
 if(quoted)throw Error('Unclosed quoted field');if(field||row.length||closed)line();if(rows.length<2)throw Error('CSV must contain a header and at least one data row');if(rows.length>10001)throw Error('Import at most 10,000 rows per file');return rows
}
const aliases={name:'name',clientname:'name',customername:'name',partyname:'name',accountname:'name',productname:'name',itemname:'name',code:'code',productcode:'code',itemcode:'code',sku:'code',group:'kind',kind:'kind',gstin:'gstin',gstnumber:'gstin',state:'state',statecode:'state',address:'address',phone:'phone',mobile:'phone',opening:'opening',openingbalance:'opening',hsn:'hsn',hsncode:'hsn',tax:'tax',gst:'tax',gstpercentage:'tax',gstrate:'tax',mrp:'mrp',batch:'batch',batchno:'batch',batchnumber:'batch',expiry:'expiry',expirydate:'expiry',pack:'pack',rate:'rate',salerate:'rate',saleprice:'rate',sellingprice:'rate',cost:'cost',purchaserate:'cost',purchaseprice:'cost',openingqty:'openingQty',openingquantity:'openingQty',openingstock:'openingQty',reorder:'reorder',reorderquantity:'reorder'}
const key=s=>aliases[s.toLowerCase().replace(/[^a-z]/g,'')]
export function prepareImport(text,type,books,{skipValidation=false}={}){
 if(!['parties','items'].includes(type))throw Error('CSV import supports Parties and Items')
 const [header,...rows]=parseCSV(text),keys=header.map(key),used=keys.filter(Boolean);if(new Set(used).size!==used.length)throw Error('Duplicate mapped CSV columns');if(!keys.includes('name'))throw Error('CSV needs a name / client name / product name column')
 const companyId=books.settings.companyId,company=books.companies.find(c=>c.id===companyId),staged={...books,[type]:[...books[type]]}
 return rows.map((values,index)=>{let record={};try{
 if(!skipValidation&&values.length!==header.length)throw Error(`Expected ${header.length} columns, got ${values.length}`)
 record=Object.fromEntries(keys.flatMap((k,i)=>k?[[k,(values[i]||'').trim()]]:[]));record={...record,id:crypto.randomUUID(),companyId}
 if(type==='parties'){record.gstin=(record.gstin||'').toUpperCase();record.state=(record.state||record.gstin.slice(0,2)||company.state).padStart(2,'0');record.address=record.address||'Aligarh, Uttar Pradesh, India 202001';const nature=(record.kind||'Debtor').toLowerCase();record.kind=['Debtor','Creditor','Cash','Bank','Expense','Income','Asset','Liability','Equity'].find(k=>k.toLowerCase()===nature)||(skipValidation?'Debtor':undefined);if(!record.kind)throw Error('Unknown account group');record.opening=record.opening||'0'}
 else{if(/^\d{2}\/\d{2}\/\d{4}$/.test(record.expiry||''))record.expiry=record.expiry.split('/').reverse().join('-');if(!skipValidation)validDate(record.expiry);else if(record.expiry){try{validDate(record.expiry)}catch{record.expiry=''}}else record.expiry='';for(const k of ['tax','mrp','rate','cost','openingQty','reorder'])record[k]=record[k]||'0'}
 for(const k of ['opening','mrp','rate','cost'])if(record[k])record[k]=record[k].replace(/[₹,]/g,'').trim()
 if(skipValidation){
  record.name=record.name||'Unnamed'
  if(type==='parties'){try{record.openingPaise=decimal(record.opening||'0')}catch{record.openingPaise=0}}
  else{for(const k of ['rate','cost','mrp']){try{record[k+'Paise']=Math.max(0,decimal(record[k]||'0'))}catch{record[k+'Paise']=0}}for(const k of ['openingQty','reorder']){try{record[k+'Milli']=Math.max(0,decimal(record[k]||'0',3))}catch{record[k+'Milli']=0}}}
 }else{record=validateMaster(type,record,staged)}
 staged[type].push(record);return {row:index+2,record,error:''}
 }catch(e){return {row:index+2,record,error:e.message}}})
}
export function importTemplate(type){return type==='parties'?csv(['name','kind','gstin','state','address','phone','opening'],[['Example Client','Debtor','','27','Client address','9876543210','0.00']]):csv(['code','name','hsn','tax','mrp','batch','expiry','pack','rate','cost','openingQty','reorder'],[['P001','Example Product','3004','5','100.00','B001','31/12/2027','10 tablets','90.00','60.00','0','10']])}
