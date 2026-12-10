import {_electron} from 'playwright'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
const dir=await mkdtemp(path.join(tmpdir(),'marg-trade-'))
const app=await _electron.launch({args:['.',`--user-data-dir=${dir}`]})
try{
 const p=await app.firstWindow(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 async function login(){await p.getByText('Most viewed reports',{exact:true}).waitFor()}
 await login()
 await p.evaluate(async()=>{const db=await new Promise(r=>{const q=indexedDB.open('marg-pharma-v1');q.onsuccess=()=>r(q.result)});const b=await new Promise(r=>{const q=db.transaction('books').objectStore('books').get('state');q.onsuccess=()=>r(q.result)});b.settings.fy='2026-2027';b.parties=[{id:'party',companyId:'company-1',name:'City Medical',kind:'Debtor',state:'27',openingPaise:0}];b.items=[{id:'item',companyId:'company-1',code:'DRUG',name:'Paracetamol',batch:'B1',hsn:'3004',tax:'12',expiry:'2027-12-31',ratePaise:10000,costPaise:6000,openingQtyMilli:100000}];await new Promise(r=>{const t=db.transaction('books','readwrite');t.objectStore('books').put(b,'state');t.oncomplete=r});db.close()})
 await p.reload();await login();await p.keyboard.press('Control+F7');await p.getByRole('button',{name:'New',exact:true}).click()
 await p.getByLabel('Date',{exact:true}).fill('2026-12-01')
 await p.getByRole('combobox',{name:'Party',exact:true}).fill('City');await p.keyboard.press('Enter')
 await p.getByRole('combobox',{name:'Item 1',exact:true}).fill('Para');await p.keyboard.press('Enter')
 await p.getByLabel('qty 1',{exact:true}).fill('2');await p.keyboard.press('Control+s')
 await p.getByRole('cell',{name:'SB/2026-2027/0001',exact:true}).waitFor()
 await p.keyboard.press('Escape')
 await p.keyboard.press('Alt+e');await p.getByRole('button',{name:'New',exact:true}).click()
 await p.getByLabel('Date',{exact:true}).fill('2026-12-02');await p.getByLabel('Valid until',{exact:true}).fill('2026-12-31');await p.getByLabel('Status',{exact:true}).selectOption('accepted')
 await p.getByRole('combobox',{name:'Party',exact:true}).fill('City');await p.keyboard.press('Enter');await p.getByRole('combobox',{name:'Item 1',exact:true}).fill('Para');await p.keyboard.press('Enter');if(await p.getByLabel('Original sale bill for returns',{exact:true}).count())throw Error('Original bill selector still shown');await p.keyboard.press('*');await p.getByRole('combobox',{name:'Return Item 1',exact:true}).fill('Para');await p.keyboard.press('Enter');await p.keyboard.press('Control+s')
 await p.getByRole('cell',{name:'EST/2026-2027/0001',exact:true}).click();await p.getByRole('button',{name:'Print/PDF',exact:true}).click()
 await p.getByText('ESTIMATE',{exact:true}).waitFor();await p.getByText('RETURN ITEMS (CR/DR NOTE ADJUSTMENT)',{exact:true}).waitFor()
 const pdf=await app.evaluate(async({BrowserWindow})=>{const data=await BrowserWindow.getAllWindows()[0].webContents.printToPDF({printBackground:true,preferCSSPageSize:true});return data.length});if(pdf<1000)throw Error('PDF empty')
 await p.keyboard.press('Escape');await p.getByRole('button',{name:'Convert to Bill',exact:true}).click();await p.getByLabel('Bill date',{exact:true}).fill('2026-12-03');await p.getByRole('button',{name:'Confirm conversion',exact:true}).click();await p.getByRole('cell',{name:'Converted',exact:true}).waitFor()
 if(!await p.getByRole('button',{name:'Convert to Bill',exact:true}).isDisabled())throw Error('Duplicate conversion enabled')
 await p.reload();await login();await p.keyboard.press('Alt+e');await p.getByRole('cell',{name:'Converted',exact:true}).waitFor()
 await p.keyboard.press('Escape');await p.keyboard.press('Alt+l');await p.getByRole('columnheader',{name:'Balance (Dr+) ₹',exact:true}).waitFor();await p.keyboard.press('Escape');
 await p.getByRole('button',{name:'Gst',exact:true}).click();await p.getByRole('menuitem',{name:'GSTR-1',exact:true}).click();await p.getByRole('columnheader',{name:'GSTIN',exact:true}).waitFor();await p.keyboard.press('Escape');
 await p.keyboard.press('F12');await p.getByLabel('Expression',{exact:true}).fill('100 * 2 + 1');await p.keyboard.press('Enter');await p.getByText('201.00',{exact:true}).waitFor();await p.keyboard.press('Escape');await p.keyboard.press('Shift+F12');await p.getByLabel('Calendar date',{exact:true}).waitFor();await p.keyboard.press('Escape');
 if(errors.length)throw Error(errors.join('\n'))
 console.log('PASS Electron sale + accepted quotation + PDF + conversion lock + persistence; zero renderer errors')
}finally{await app.close();await rm(dir,{recursive:true,force:true})}
