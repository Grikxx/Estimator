import {_electron} from 'playwright'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
const dir=await mkdtemp(path.join(tmpdir(),'marg-import-'))
const app=await _electron.launch({args:['.',`--user-data-dir=${dir}`]})
try{
 const p=await app.firstWindow(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.getByText('Most viewed reports',{exact:true}).waitFor()
 await p.keyboard.press('Control+l');await p.getByRole('button',{name:'Import CSV',exact:true}).click()
 const clients={name:'clients.csv',mimeType:'text/csv',buffer:Buffer.from('Client Name,State Code,Opening Balance\nCSV Client,27,125.25')}
 await p.getByLabel('CSV file',{exact:true}).setInputFiles(clients);await p.getByText('1 rows · 1 valid · 0 errors. Preview shows the first 50 rows.',{exact:true}).waitFor();await p.getByRole('button',{name:'Import 1 records',exact:true}).click();await p.getByRole('cell',{name:'CSV Client',exact:true}).waitFor()
 await p.getByRole('button',{name:'Import CSV',exact:true}).click();await p.getByLabel('CSV file',{exact:true}).setInputFiles(clients);await p.getByRole('cell',{name:'Duplicate master record',exact:true}).waitFor();if(!await p.getByRole('button',{name:'Import 1 records',exact:true}).isDisabled())throw Error('Duplicate import enabled');
 await p.getByLabel('CSV file',{exact:true}).setInputFiles({name:'mixed.csv',mimeType:'text/csv',buffer:Buffer.from('Client Name,State Code,Opening Balance\nCSV Client,27,125.25\nCSV Client 2,27,50.00')});await p.getByText('2 rows · 1 valid · 1 errors. Preview shows the first 50 rows. Error rows will be skipped.',{exact:true}).waitFor();await p.getByRole('button',{name:'Import 1 valid records',exact:true}).click();await p.getByRole('cell',{name:'CSV Client 2',exact:true}).waitFor()
 await p.keyboard.press('Escape')
 await p.keyboard.press('Control+i');await p.getByRole('button',{name:'Import CSV',exact:true}).click();await p.getByLabel('CSV file',{exact:true}).setInputFiles({name:'products.csv',mimeType:'text/csv',buffer:Buffer.from('code,name,hsn,tax,batch,expiry,rate,cost,openingQty\nCSV01,CSV Product,3004,5,CB1,31/12/2027,90.00,60.00,10')});await p.getByText('1 rows · 1 valid · 0 errors. Preview shows the first 50 rows.',{exact:true}).waitFor();await p.getByRole('button',{name:'Import 1 records',exact:true}).click();await p.getByRole('cell',{name:'CSV Product',exact:true}).waitFor()
 const state=await p.evaluate(async()=>{const db=await new Promise(r=>{const q=indexedDB.open('marg-pharma-v1');q.onsuccess=()=>r(q.result)});const b=await new Promise(r=>{const q=db.transaction('books').objectStore('books').get('state');q.onsuccess=()=>r(q.result)});db.close();return b});if(state.parties.length!==2||state.items.length!==1||state.items[0].openingQtyMilli!==10000||state.parties[0].openingPaise!==12525)throw Error('Imported persisted values incorrect')
 if(errors.length)throw Error(errors.join('\n'))
 console.log('PASS CSV client/product import preview, duplicate blocking, atomic persistence and Esc; zero renderer errors')
}finally{await app.close();await rm(dir,{recursive:true,force:true})}
