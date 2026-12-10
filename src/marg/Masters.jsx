import React,{useEffect,useRef,useState} from 'react'
import CsvImport from './CsvImport'
import DateInput from './DateInput'
function MasterDate({name,initial}){const [v,setV]=useState(initial||'');return <DateInput name={name} value={v} onChange={setV}/>}
import {masterTypes,schemas,validateMaster,referenced} from './masters'
export default function Masters({screen,books,save}){
 const type=masterTypes[screen],companyId=books.settings.companyId
 const [search,setSearch]=useState(''),[edit,setEdit]=useState(null),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState(''),[remove,setRemove]=useState(false),[importing,setImporting]=useState(false),[message,setMessage]=useState('')
 const tbodyRef=useRef(null)
 useEffect(()=>{const back=e=>{if(edit||remove||importing){e.preventDefault();setEdit(null);setDirty(false);setRemove(false);setImporting(false)}};window.addEventListener('marg-back',back);return()=>window.removeEventListener('marg-back',back)},[edit,remove,importing])
 const rows=books[type].filter(x=>(type==='companies'||type==='groups'||x.companyId===companyId)&&Object.values(x).join(' ').toLowerCase().includes(search.toLowerCase()))
 function modify(){const row=rows.find(x=>x.id===selected);if(row){setEdit(row);setDirty(false);setRemove(false)}}
 async function submit(e){e.preventDefault();try{let row={...edit,...Object.fromEntries(new FormData(e.target)),companyId};row=validateMaster(type,row,books);if(edit.id&&referenced(books,type,edit.id)&&type==='items'&&['openingQty','cost','code','batch'].some(k=>row[k]!==edit[k]))throw Error('Used item: opening stock, cost, code and batch are locked');await save({...books,[type]:[...books[type].filter(x=>x.id!==row.id),{...row,id:row.id||crypto.randomUUID()}]});setEdit(null);setDirty(false);setError('')}catch(e){setError(e.message)}}
 async function deletion(){try{if(referenced(books,type,selected))throw Error('Record is in use and cannot be deleted');await save({...books,[type]:books[type].filter(x=>x.id!==selected)});setRemove(false)}catch(e){setError(e.message)}}
 function move(dir){
  if(!rows.length)return
  const cur=rows.findIndex(x=>x.id===selected)
  const next=cur===-1?(dir>0?0:rows.length-1):(cur+dir+rows.length)%rows.length
  setSelected(rows[next].id)
  const tr=tbodyRef.current?.children[next]
  tr?.focus();tr?.scrollIntoView({block:'nearest'})
 }
 function onKey(e){
  if(edit||importing)return
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();move(e.key==='ArrowDown'?1:-1);return}
  const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase()
  if(mod&&k==='n'){e.preventDefault();setEdit({});setDirty(false);setError('')}
  else if(((mod&&k==='e')||e.key==='F2')&&selected){e.preventDefault();modify()}
  else if((e.key==='Delete'&&(e.ctrlKey||!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)))&&selected){e.preventDefault();setRemove(true)}
  else if(mod&&k==='m'&&['parties','items'].includes(type)){e.preventDefault();setImporting(true)}
 }
 if(importing)return <CsvImport type={type} books={books} save={save} cancel={message=>{setImporting(false);setMessage(message||'')}}/>
 return <section onKeyDown={onKey}>{message&&<p role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}{edit?<form data-dirty={dirty?'true':undefined} onChange={()=>setDirty(true)} onSubmit={submit}><h3>{edit.id?'Modify':'New'} {screen}</h3>{schemas[type].map(([key,label,options])=><label key={key}>{label}{Array.isArray(options)?<select name={key} defaultValue={edit[key]||options[0]}>{options.map(x=><option key={x}>{x}</option>)}</select>:options==='date'?<MasterDate name={key} initial={edit[key]||''}/>:<input autoFocus={key==='name'||key==='code'} name={key} type="text" required={['name','code'].includes(key)} defaultValue={edit[key]||(key==='state'?'27':key==='address'?'Aligarh, Uttar Pradesh, India 202001':'')}/>}</label>)}{type==='parties'&&<label>Custom group<select name="groupId" defaultValue={edit.groupId||''}><option value="">None</option>{books.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}<div><button>Save (Ctrl+S)</button><button type="button" onClick={()=>{if(!dirty||window.confirm('You have unsaved changes. Leave without saving?')){setEdit(null);setDirty(false)}}}>Cancel</button></div></form>:<><div className="toolbar"><input aria-label="Search masters" autoFocus placeholder="Search as you type…" value={search} onChange={e=>setSearch(e.target.value)}/><button title="Ctrl+N" onClick={()=>{setEdit({});setDirty(false);setError('')}}>New</button><button title="Ctrl+E or F2" disabled={!selected} onClick={modify}>Modify</button><button title="Delete" disabled={!selected} onClick={()=>setRemove(true)}>Delete</button>{['parties','items'].includes(type)&&<button title="Ctrl+M" onClick={()=>setImporting(true)}>Import CSV</button>}</div>{remove&&<p>Delete selected record? <button onClick={deletion}>Confirm delete</button><button onClick={()=>setRemove(false)}>Cancel</button></p>}<table><thead><tr>{schemas[type].map(([,label])=><th key={label}>{label}</th>)}</tr></thead><tbody ref={tbodyRef}>{rows.map(row=><tr key={row.id} tabIndex={0} className={selected===row.id?'selected':''} onFocus={()=>setSelected(row.id)} onClick={()=>setSelected(row.id)} onDoubleClick={()=>setEdit(row)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setEdit(row)}}}>{schemas[type].map(([key])=><td key={key}>{row[key]||'—'}</td>)}</tr>)}</tbody></table>{!rows.length&&<p>No records. Choose New to create one.</p>}<p><small>↑↓: navigate list · Enter: modify · Ctrl+N: New · Ctrl+E/F2: Modify · Del: Delete{['parties','items'].includes(type)?' · Ctrl+M: Import CSV':''}</small></p></>}</section>
}
