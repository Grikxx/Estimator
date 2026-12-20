import React, { useEffect, useRef, useState } from 'react'
import Picker from './Picker'
import DateInput from './DateInput'
import ReturnItems from './ReturnItems'
import { quotationTotals } from './quotation'
import ItemGrid from './ItemGrid'
import {blankLine} from './line'
import {calculate,fixed,money} from './money'
import {cashTypes,quoteType,replay,saveDocument} from './engine'
import {validateMaster} from './masters'
import {today,financialYear} from './store'
export default function DocumentForm({books,save,draft,cancel,onPrint}){
 const initialDate=financialYear(today())===books.settings.fy?today():books.settings.fy.split('-')[0]+'-04-01'
 const [d,setD]=useState({...draft,lines:draft.lines||[blankLine()],returnLines:draft.returnLines||[],date:draft.date||initialDate,validUntil:draft.validUntil||initialDate,dueDate:draft.dueDate||draft.date||initialDate,status:draft.status||'draft',amount:draft.amount||'0',debit:draft.debit||(draft.type==='Payment'?'':'cash'),credit:draft.credit||(draft.type==='Payment'?'cash':''),terms:draft.terms||'Rates valid until the validity date. Subject to stock availability.'}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[qc,setQc]=useState(null),[qcError,setQcError]=useState('')
 const focusTarget=useRef(''),printRef=useRef(null),formRef=useRef(null),actionsRef=useRef(null)
 const patch=p=>{setDirty(true);setD({...d,...p})},cash=cashTypes.includes(d.type),quote=d.type===quoteType,needsParty=!cash&&!d.partyId,companyId=books.settings.companyId,parties=books.parties.filter(x=>x.companyId===companyId),items=books.items.filter(x=>x.companyId===companyId)
 function openQc(type,name,extra={}){
  const companyState=books.companies.find(c=>c.id===companyId)?.state||'27'
  setQcError('')
  setQc(type==='parties'?{type:'parties',name,kind:'Debtor',phone:'',gstin:'',state:companyState,address:'Aligarh, Uttar Pradesh, India 202001'}:{type:'items',name,rate:'',cost:'',mrp:'',tax:'5',code:'',batch:'',hsn:'',expiry:'',...extra})
 }
 async function saveQc(){
  try{
   const id=crypto.randomUUID()
   const row=validateMaster(qc.type,{...qc,id,companyId},books)
   const nextBooks=qc.type==='items'?replay({...books,items:[...books.items,row]}):{...books,parties:[...books.parties,row]}
   await save(nextBooks)
   if(qc.type==='parties'){
    setError('');patch({partyId:row.id,returnSourceId:undefined,returnLines:[]})
   }else{
    const key=qc.target||'lines',purchase=d.type.startsWith('Purchase')
    const updated=(d[key]||[]).map((r,i)=>i===qc.rowIndex?{...r,itemId:row.id,rate:fixed(row[purchase?'costPaise':'ratePaise']||0),mrp:fixed(row.mrpPaise||0),tax:d.gstRate!==undefined&&d.gstRate!==''?d.gstRate:(row.tax||'0'),disc:row.returnDisc||'0',name:row.name,batch:row.batch,hsn:row.hsn,pack:row.pack,expiry:row.expiry}:r)
    patch({[key]:updated})
   }
   setQc(null);setQcError('')
  }catch(e){setQcError(e.message)}
 }
 let totals=null,mathError='';try{if(!cash){const interstate=parties.find(p=>p.id===d.partyId)?.state!==books.companies.find(c=>c.id===companyId).state;totals=quote?quotationTotals(d.lines,d.returnLines,interstate):calculate(d.lines,interstate)}}catch(e){mathError=e.message}
 useEffect(()=>{if(!focusTarget.current)return;const prefix=focusTarget.current==='return'?'Return Item ':'Item ';focusTarget.current='';const fields=document.querySelectorAll(`[aria-label^="${prefix}"]`);fields[fields.length-1]?.focus()},[d.lines.length,d.returnLines.length])
 useEffect(()=>{if(cash)return;const add=()=>{if(!d.partyId){setError('Select a party first');formRef.current?.querySelector('[aria-label="Party"]')?.focus();return}setDirty(true);focusTarget.current='sale';setD(current=>({...current,lines:[...(current.lines||[]),blankLine(current.gstRate!==undefined&&current.gstRate!==''?current.gstRate:'0')]}))};window.addEventListener('marg-add-item',add);return()=>window.removeEventListener('marg-add-item',add)},[cash,d.partyId])
 useEffect(()=>{if(!quote)return;const add=()=>{if(!d.partyId){setError('Select a party first');formRef.current?.querySelector('[aria-label="Party"]')?.focus();return}setDirty(true);focusTarget.current='return';setD(current=>({...current,lines:(current.lines||[]).filter(l=>l.itemId),returnLines:[...(current.returnLines||[]),blankLine(current.gstRate!==undefined&&current.gstRate!==''?current.gstRate:'0')]}))};window.addEventListener('marg-return-item',add);return()=>window.removeEventListener('marg-return-item',add)},[quote,d.partyId])
 async function submit(e){e.preventDefault();if(needsParty){setError('Select a party first');formRef.current?.querySelector('[aria-label="Party"]')?.focus();return}setBusy(true);try{const clean=quote?{...d,validUntil:d.validUntil&&d.validUntil>=d.date?d.validUntil:d.date}:d;await save(saveDocument(books,clean));setDirty(false);cancel()}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function saveAndPrint(){
  if(needsParty){setError('Select a party first');formRef.current?.querySelector('[aria-label="Party"]')?.focus();return}
  setBusy(true);setError('')
  try{
   const id=d.id||crypto.randomUUID()
   const clean=quote?{...d,id,validUntil:d.validUntil&&d.validUntil>=d.date?d.validUntil:d.date}:{...d,id}
   const next=saveDocument(books,clean)
   await save(next)
   setDirty(false)
   const saved=next.documents.find(x=>x.id===id)
   if(onPrint&&saved)onPrint(saved)
   else cancel()
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{
  const onKey=e=>{
   if(e.defaultPrevented||qc||busy||e.target.closest('.pip-calc,[role="menu"]'))return
   if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.key.toLowerCase()==='p'){e.preventDefault();saveAndPrint();return}
   if(e.key==='End'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();if(needsParty){setError('Select a party first');const party=formRef.current?.querySelector('[aria-label="Party"]');party?.focus();party?.scrollIntoView({block:'center'})}else{printRef.current?.focus();window.scrollTo({top:document.documentElement.scrollHeight})}return}
   if(['ArrowLeft','ArrowRight'].includes(e.key)&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&actionsRef.current?.contains(e.target)&&e.target.tagName==='BUTTON'){const btns=[...actionsRef.current.querySelectorAll('button:not([disabled])')],cur=btns.indexOf(e.target);if(cur!==-1&&btns.length){e.preventDefault();btns[(cur+(e.key==='ArrowRight'?1:-1)+btns.length)%btns.length]?.focus()}return}
   if(e.key==='Enter'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!formRef.current?.contains(e.target)){e.preventDefault();formRef.current?.querySelector('input:not([disabled]):not([type="hidden"])')?.focus()}
  }
  window.addEventListener('keydown',onKey)
  return()=>window.removeEventListener('keydown',onKey)
 })
 const accounts=[{id:'cash',name:'Cash'},{id:'bank',name:'Bank'},...parties]
 return <form ref={formRef} data-dirty={dirty?'true':undefined} data-quotation={quote?'true':undefined} onSubmit={submit}><h3>{d.id?'Modify':'New'} {d.type} · {d.number||'Auto number on save'}</h3>{(error||mathError)&&<p role="alert" className="error">{error||mathError}</p>}
 <label>Date<DateInput value={d.date} required onChange={date=>patch(quote?{date,validUntil:date}:{date})}/></label>
 {cash?<><label>Amount ₹<input value={d.amount} onChange={e=>patch({amount:e.target.value})}/></label>{['debit','credit'].map(k=><label key={k}>{k==='debit'?'Debit account':'Credit account'}<select value={d[k]} onChange={e=>patch({[k]:e.target.value})}><option value="">Select account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>)}{['Cheques/Cash','P.D. Cheques/Cash'].includes(d.type)&&<><label>Cheque/reference<input value={d.reference||''} onChange={e=>patch({reference:e.target.value})}/></label><label>Due date<DateInput value={d.dueDate||d.date} onChange={dueDate=>patch({dueDate})}/></label><label>Status<select aria-label="Status" value={d.status} onChange={e=>patch({status:e.target.value})}><option value="draft">Pending</option><option value="cleared">Cleared</option></select></label></>}</>:<><Picker label="Party" rows={parties} value={d.partyId} onChange={partyId=>{if(partyId)setError('');patch({partyId,returnSourceId:undefined,returnLines:[]})}} onCreate={name=>openQc('parties',name)}/>
 {d.type.endsWith('Return')&&<label>Original bill<select value={d.sourceId||''} onChange={e=>patch({sourceId:e.target.value})}><option value="">Select original bill</option>{books.documents.filter(x=>x.companyId===companyId&&x.partyId===d.partyId&&x.type===(d.type==='Sale Return'?'Sale Bill':'Purchase Bill')).map(x=><option key={x.id} value={x.id}>{x.number}</option>)}</select></label>}
 {needsParty&&<p role="status"><small>Please select a party before entering items, saving, or printing.</small></p>}
 <fieldset disabled={needsParty} style={{border:'none',padding:0,margin:0}}>
 <h3>{quote?'Sale Items':'Items'}</h3><ItemGrid lines={d.lines} setLines={lines=>patch({lines})} items={items} purchase={d.type.startsWith('Purchase')} totals={totals} defaultTax={d.gstRate} onCreateItem={(rowIndex,name)=>openQc('items',name,{target:'lines',rowIndex})}/>{quote&&<ReturnItems draft={d} books={books} patch={patch} defaultTax={d.gstRate} onCreateItem={(rowIndex,name)=>openQc('items',name,{target:'returnLines',rowIndex})}/>}
 </fieldset>
 {qc&&<div className="portal-box" role="dialog" aria-label={`Quick create ${qc.type==='parties'?'client':'item'}`} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();saveQc()}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setQc(null)}}}>
  <h4>Quick Create {qc.type==='parties'?'Client / Party':'Item'} (only Name is required)</h4>
  {qcError&&<p role="alert" className="error">{qcError}</p>}
  <div className="toolbar">
   <label>Name<input value={qc.name} onChange={e=>setQc({...qc,name:e.target.value})}/></label>
   {qc.type==='parties'?<>
    <label>Phone<input autoFocus value={qc.phone} onChange={e=>setQc({...qc,phone:e.target.value})}/></label>
    <label>GSTIN<input value={qc.gstin} onChange={e=>setQc({...qc,gstin:e.target.value})}/></label>
    <label>State<input value={qc.state} onChange={e=>setQc({...qc,state:e.target.value})}/></label>
    <label>Address<input value={qc.address} onChange={e=>setQc({...qc,address:e.target.value})}/></label>
   </>:<>
    <label>Sale rate ₹<input autoFocus inputMode="decimal" value={qc.rate} onChange={e=>setQc({...qc,rate:e.target.value})}/></label>
    <label>MRP ₹<input inputMode="decimal" value={qc.mrp} onChange={e=>setQc({...qc,mrp:e.target.value})}/></label>
    <label>GST %<select value={qc.tax} onChange={e=>setQc({...qc,tax:e.target.value})}>{['0','5','12','18','28','40'].map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Code<input value={qc.code} onChange={e=>setQc({...qc,code:e.target.value})}/></label>
    <label>Batch<input value={qc.batch} onChange={e=>setQc({...qc,batch:e.target.value})}/></label>
   </>}
  </div>
  <div className="toolbar"><button type="button" onClick={saveQc}>Save &amp; Select (Enter)</button><button type="button" onClick={()=>setQc(null)}>Cancel (Esc)</button></div>
 </div>}
 {totals&&<div className="total">Taxable: ₹{money(totals.net)} · CGST: {money(totals.cgst)} · SGST: {money(totals.sgst)} · IGST: {money(totals.igst)} · Round: {money(totals.rounding)}{quote&&<p>Sale value ₹{money(totals.salesTotal)} − Return credit ₹{money(totals.returnsTotal)}</p>}<h3>{quote?'Net estimate':'Total'} ₹{money(totals.total)}</h3></div>}</>}
 {(quote||!cash)&&<fieldset disabled={needsParty} className="toolbar" style={{border:'none',padding:0,margin:0}}>{quote&&<label>Terms<textarea value={d.terms} onChange={e=>patch({terms:e.target.value})}/></label>}{!cash&&<label>GST %<input aria-label="GST %" inputMode="decimal" placeholder="Per item" value={d.gstRate??''} onChange={e=>{const val=e.target.value;const valid=/^\d+(?:\.\d{1,2})?$/.test(val.trim());setDirty(true);setD(curr=>({...curr,gstRate:val,...(valid?{lines:(curr.lines||[]).map(l=>({...l,tax:val.trim()})),returnLines:(curr.returnLines||[]).map(l=>({...l,tax:val.trim()}))}:{})}))}}/></label>}</fieldset>}
 <div ref={actionsRef}><button ref={printRef} type="button" disabled={busy||needsParty} onClick={saveAndPrint}>Print (Alt+P)</button><button disabled={busy||needsParty}>Save (Ctrl+S)</button><button type="button" onClick={()=>{if(!dirty||window.confirm('You have unsaved changes. Leave without saving?'))cancel()}}>Cancel (Esc)</button></div></form>
}
