import {_electron} from 'playwright'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
const dir=await mkdtemp(path.join(tmpdir(),'marg-test-'))
const app=await _electron.launch({args:['.',`--user-data-dir=${dir}`]})
try{
 const p=await app.firstWindow(),errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.getByText('Most viewed reports',{exact:true}).waitFor()
 await p.keyboard.press('F1');await p.getByRole('button',{name:'Confirm',exact:true}).waitFor()
 await p.keyboard.press('Escape');await p.keyboard.press('Alt+m');await p.keyboard.press('ArrowDown');await p.keyboard.press('Escape')
 await p.keyboard.press('Control+l');await p.getByRole('button',{name:'New',exact:true}).click();await p.getByLabel('Account name',{exact:true}).fill('Test customer');await p.getByLabel('Opening balance',{exact:false}).fill('100.25');await p.getByRole('button',{name:'Save (Ctrl+S)',exact:true}).click();await p.getByRole('cell',{name:'Test customer',exact:true}).waitFor();await p.getByLabel('Search masters').fill('missing');if(await p.getByRole('cell',{name:'Test customer',exact:true}).count())throw Error('Search failed');await p.keyboard.press('Escape');
 await p.keyboard.press('Alt+e');await p.getByRole('button',{name:'New',exact:true}).waitFor()
 await p.keyboard.press('Escape');await p.getByText('Most viewed reports',{exact:true}).waitFor()
 if(errors.length)throw Error(errors.join('\n'))
 console.log('PASS Electron login, company, menus, shortcuts, Esc; no renderer errors')
}finally{await app.close();await rm(dir,{recursive:true,force:true})}
