import {_electron} from 'playwright'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {menus,access} from '../../src/marg/menus.js'
import {keymap} from '../../src/marg/keymap.js'
const dir=await mkdtemp(path.join(tmpdir(),'marg-navigation-'))
const app=await _electron.launch({args:['.',`--user-data-dir=${dir}`]})
try{
 const p=await app.firstWindow(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.getByText('Most viewed reports',{exact:true}).waitFor()
 let count=0
 for(const [name,entries] of Object.entries(menus))for(let i=0;i<entries.length;i++){
 await p.keyboard.press('Alt+'+access[name]);await p.locator('[role="menuitem"]').first().waitFor();for(let j=0;j<i;j++)await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter')
 if(entries[i]==='Calculator'){await p.getByRole('dialog',{name:'Calculator'}).waitFor();await p.keyboard.press('Escape');await p.getByRole('dialog',{name:'Calculator'}).waitFor({state:'detached'});await p.getByText('Most viewed reports',{exact:true}).waitFor();count++;continue}
 await p.locator('main>.title').filter({hasText:entries[i]}).waitFor();if(await p.getByText('Not available',{exact:true}).count())throw Error('Stub: '+entries[i]);await p.keyboard.press('Escape');await p.getByText('Most viewed reports',{exact:true}).waitFor();count++
 }
 for(const [key,target] of Object.entries(keymap)){if(key==='*')continue;await p.keyboard.press(key.replace('Ctrl+','Control+'));if(target==='Calculator'){await p.getByRole('dialog',{name:'Calculator'}).waitFor();await p.keyboard.press('Escape');await p.getByRole('dialog',{name:'Calculator'}).waitFor({state:'detached'});await p.getByText('Most viewed reports',{exact:true}).waitFor();continue}await p.locator('main>.title').filter({hasText:target==='Save'?'Flush Memory':target}).waitFor();await p.keyboard.press('Escape');await p.getByText('Most viewed reports',{exact:true}).waitFor()}
 if(errors.length)throw Error(errors.join('\n'))
 console.log(`PASS keyboard-only navigation: ${count} menu destinations and ${Object.keys(keymap).length-1} shortcuts; no stubs or renderer errors`)
}finally{await app.close();await rm(dir,{recursive:true,force:true})}
