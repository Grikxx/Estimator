import {_electron} from 'playwright'
import {mkdtemp,rm,readdir,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
const dir=await mkdtemp(path.join(tmpdir(),'marg-appimage-'))
const file=(await readdir('release')).find(f=>f.endsWith('.AppImage'))
if(!file)throw Error('No AppImage in release/')
const app=await _electron.launch({executablePath:path.resolve('release',file),args:[`--user-data-dir=${dir}`]})
try{
 const p=await app.firstWindow(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.getByText('Most viewed reports',{exact:true}).waitFor()
 await mkdir('release/verification',{recursive:true});await p.screenshot({path:'release/verification/appimage-home.png'})
 await p.keyboard.press('Alt+e');await p.getByRole('button',{name:'New',exact:true}).click();await p.getByLabel('Valid until',{exact:true}).waitFor();await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.keyboard.press('F12');await p.getByLabel('Expression',{exact:true}).fill('123456.78+0.22');await p.keyboard.press('Enter');await p.getByText('1,23,457.00',{exact:true}).waitFor()
 if(errors.length)throw Error(errors.join('\n'))
 console.log('PASS actual AppImage: launch, login, home, quotation form, Esc and calculator; zero renderer errors')
}finally{await app.close();await rm(dir,{recursive:true,force:true})}
