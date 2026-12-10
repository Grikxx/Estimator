import React,{useMemo,useState} from 'react'
import {carryForwardFy,computeClosingSnapshot,fyRange,hasPendingCarryForward,nextFy,prevFy} from './fy'
import {fixed,money} from './money'

const FY_LIST=Array.from({length:15},(_,i)=>`${2020+i}-${2021+i}`)

export default function FinancialYear({books,save,back}){
 const companyId=books.settings.companyId
 const activeFy=books.settings.fy
 const pending=useMemo(()=>hasPendingCarryForward(books,companyId,activeFy),[books,companyId,activeFy])
 const [selectedFy,setSelectedFy]=useState(activeFy)
 const [fromFy,setFromFy]=useState(()=>pending?pending.fromFy:activeFy)
 const [toFy,setToFy]=useState(()=>pending?pending.toFy:nextFy(activeFy))
 const [message,setMessage]=useState('')
 const [error,setError]=useState('')

 const preview=useMemo(()=>computeClosingSnapshot(books,companyId,fromFy),[books,companyId,fromFy])
 const parties=useMemo(()=>books.parties.filter(p=>p.companyId===companyId),[books.parties,companyId])
 const items=useMemo(()=>books.items.filter(i=>i.companyId===companyId),[books.items,companyId])

 async function switchFy(target){
  setError('');setMessage('')
  try{
   await save({...books,settings:{...books.settings,fy:target}})
   setSelectedFy(target)
   setMessage(`Switched to Financial Year ${target} (1 April ${target.split('-')[0]} – 31 March ${target.split('-')[1]}).`)
  }catch(e){setError(e.message)}
 }

 async function doCarryForward(switchAfter){
  setError('');setMessage('')
  if(fromFy===toFy){setError('Source and target financial years must be different.');return}
  try{
   const next=carryForwardFy(books,fromFy,toFy,{switchTo:switchAfter})
   await save(next)
   if(switchAfter)setSelectedFy(toFy)
   setMessage(`Carried forward accounting data (party balances, cash/bank & closing stock) from FY ${fromFy} to FY ${toFy}.`)
  }catch(e){setError(e.message)}
 }

 const compMeta=books.fyMeta?.[companyId]||{}

 return <section>
  {error&&<p className="error" role="alert">{error}</p>}
  {message&&<p className="portal-ok" role="status">{message}</p>}

  {pending&&<div className="sync-banner" role="alert">
   <span><b>Changes detected in FY {pending.fromFy}</b> since the last carry forward to FY {pending.toFy}.</span>
   <button type="button" onClick={()=>{setFromFy(pending.fromFy);setToFy(pending.toFy);void doCarryForward(false)}}>Carry Forward Updated Data ({pending.fromFy} → {pending.toFy})</button>
  </div>}

  <div className="portal-card" style={{marginBottom:'12px'}}>
   <h3>Select Active Financial Year</h3>
   <div className="toolbar">
    <label>View Financial Year
     <select aria-label="View Financial Year" value={selectedFy} onChange={e=>setSelectedFy(e.target.value)}>
      {FY_LIST.map(y=><option key={y} value={y}>{y} (Apr {y.split('-')[0]} – Mar {y.split('-')[1]})</option>)}
     </select>
    </label>
    <button type="button" onClick={()=>switchFy(selectedFy)}>Switch to {selectedFy}</button>
    <button type="button" onClick={back}>Back (Esc)</button>
   </div>
   <table>
    <thead><tr><th>Financial Year</th><th>Period</th><th>Documents</th><th>Carried From</th><th>Status</th><th></th></tr></thead>
    <tbody>
     {FY_LIST.filter(y=>{
      const {from,to}=fyRange(y)
      return y===activeFy||compMeta[y]||books.documents.some(d=>d.companyId===companyId&&d.date>=from&&d.date<=to)
     }).map(y=>{
      const {from,to}=fyRange(y)
      const count=books.documents.filter(d=>d.companyId===companyId&&d.date>=from&&d.date<=to).length
      const meta=compMeta[y]
      const yPending=hasPendingCarryForward(books,companyId,y)
      return <tr key={y} className={y===activeFy?'selected':''}>
       <td><b>{y}</b>{y===activeFy?' (Active)':''}</td>
       <td>01/04/{y.split('-')[0]} – 31/03/{y.split('-')[1]}</td>
       <td className="number">{count}</td>
       <td>{meta?.carriedFrom||'—'}</td>
       <td>{yPending?`Edit pending from ${yPending.fromFy}`:meta?.carriedAt?`Synced ${meta.carriedAt.slice(0,10)}`:'—'}</td>
       <td>{y!==activeFy&&<button type="button" onClick={()=>switchFy(y)}>Open</button>}</td>
      </tr>
     })}
    </tbody>
   </table>
  </div>

  <div className="portal-card">
   <h3>Carry Forward Accounting Data (1st April Rollover / Sync Edits)</h3>
   <div className="toolbar">
    <label>From Financial Year (Closing as of 31 Mar)
     <select aria-label="From Financial Year" value={fromFy} onChange={e=>{const v=e.target.value;setFromFy(v);setToFy(nextFy(v))}}>
      {FY_LIST.map(y=><option key={y} value={y}>{y}</option>)}
     </select>
    </label>
    <label>To Financial Year (Opening on 1 Apr)
     <select aria-label="To Financial Year" value={toFy} onChange={e=>setToFy(e.target.value)}>
      {FY_LIST.map(y=><option key={y} value={y}>{y}</option>)}
     </select>
    </label>
    <button type="button" onClick={()=>doCarryForward(true)}>Carry Forward &amp; Open {toFy}</button>
    <button type="button" onClick={()=>doCarryForward(false)}>Carry Forward Only</button>
    <button type="button" onClick={()=>{setFromFy(prevFy(activeFy));setToFy(activeFy)}}>Sync Previous Year ({prevFy(activeFy)} → {activeFy})</button>
   </div>

   <p><small>Closing balances as of <b>31/03/{fromFy.split('-')[1]}</b> ({preview.docCount} documents in {fromFy}) — Cash: <b>₹{money(preview.cashBalance)}</b> · Bank: <b>₹{money(preview.bankBalance)}</b></small></p>

   <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'12px',marginTop:'8px'}}>
    <div>
     <h4>Party Closing Balances ({parties.length})</h4>
     <table>
      <thead><tr><th>Party</th><th>Group</th><th className="number">Closing ₹</th></tr></thead>
      <tbody>
       {parties.map(p=>{
        const bal=preview.partyBalances[p.id]||0
        return <tr key={p.id}><td>{p.name}</td><td>{p.kind}</td><td className="number">{money(Math.abs(bal))} {bal>=0?'Dr':'Cr'}</td></tr>
       })}
       {!parties.length&&<tr><td colSpan={3}>No parties</td></tr>}
      </tbody>
     </table>
    </div>
    <div>
     <h4>Item Closing Stock ({items.length})</h4>
     <table>
      <thead><tr><th>Item</th><th>Batch</th><th className="number">Qty</th><th className="number">Value ₹</th></tr></thead>
      <tbody>
       {items.map(i=>{
        const s=preview.itemStock[i.id]||{qty:0,value:0}
        return <tr key={i.id}><td>{i.name}</td><td>{i.batch}</td><td className="number">{fixed(s.qty,3)}</td><td className="number">{money(s.value)}</td></tr>
       })}
       {!items.length&&<tr><td colSpan={4}>No items</td></tr>}
      </tbody>
     </table>
    </div>
   </div>
  </div>
 </section>
}
