import React,{useEffect,useState} from 'react'
import {estimateLedgerData} from './reports'
import {displayDate,money} from './money'
import DateInput from './DateInput'

export default function EstimateLedgerModal({books,initialPartyId='',onClose}){
 const companyId=books.settings.companyId
 const fy=books.settings.fy.split('-')
 const [from,setFrom]=useState(fy[0]+'-04-01')
 const [to,setTo]=useState(fy[1]+'-03-31')
 const [partyId,setPartyId]=useState(initialPartyId||'')
 const [includePayments,setIncludePayments]=useState(true)
 const parties=books.parties.filter(p=>p.companyId===companyId)
 const party=parties.find(p=>p.id===partyId)

 useEffect(()=>{
  const onKey=e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}
  }
  window.addEventListener('keydown',onKey,true)
  return()=>window.removeEventListener('keydown',onKey,true)
 },[onClose])

 let data={columns:[],rows:[],summary:{totalSales:0,totalReturns:0,totalDebit:0,totalCredit:0,closing:0}},error=''
 try{
  if(from>to)throw Error('From date must not follow To date')
  data=estimateLedgerData(books,companyId,from,to,partyId,includePayments)
 }catch(e){error=e.message}

 const bal=data.summary.closing
 return <div className="ledger-overlay" role="dialog" aria-modal="true" aria-label="Party Estimate Ledger" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="ledger-modal">
   <div className="ledger-modal-head">
    <span>Estimate Party Ledger {party?`— ${party.name}`:''}</span>
    <button type="button" onClick={onClose}>Close (Esc)</button>
   </div>
   <div className="toolbar" style={{background:'#d4d0c8',borderBottom:'1px solid #777'}}>
    <label>Party
     <select aria-label="Ledger party" value={partyId} onChange={e=>setPartyId(e.target.value)}>
      <option value="">All parties</option>
      {parties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select>
    </label>
    <label>From<DateInput value={from} onChange={setFrom}/></label>
    <label>To<DateInput value={to} onChange={setTo}/></label>
    <label className="inline-check"><input type="checkbox" checked={includePayments} onChange={e=>setIncludePayments(e.target.checked)}/>Include Receipts/Payments</label>
    <button type="button" onClick={()=>window.print()}>Print</button>
   </div>
   <div className="ledger-modal-body">
    {error?<p className="error" role="alert">{error}</p>:<>
     <div style={{display:'flex',gap:'16px',flexWrap:'wrap',marginBottom:'8px',padding:'6px 8px',background:'#f4f6f9',border:'1px solid #bbb'}}>
      <span><b>Sale Estimates:</b> ₹{money(data.summary.totalSales)}</span>
      <span><b>Returns:</b> ₹{money(data.summary.totalReturns)}</span>
      <span><b>Total Debit:</b> ₹{money(data.summary.totalDebit)}</span>
      <span><b>Total Credit:</b> ₹{money(data.summary.totalCredit)}</span>
      <span><b>Closing Balance:</b> ₹{money(Math.abs(bal))} {bal>=0?'Dr':'Cr'}</span>
     </div>
     <table>
      <thead><tr>{data.columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
      <tbody>
       {data.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} className={j>=4?'number':undefined}>{/^\d{4}-\d{2}-\d{2}$/.test(String(cell))?displayDate(cell):cell}</td>)}</tr>)}
       {!data.rows.length&&<tr><td colSpan={data.columns.length}>No estimate ledger entries for this period.</td></tr>}
      </tbody>
     </table>
    </>}
   </div>
  </div>
 </div>
}
