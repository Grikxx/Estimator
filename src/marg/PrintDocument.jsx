import React,{useCallback,useEffect,useMemo,useState} from 'react'
import {money,displayDate} from './money'
import {numberToWords,formatShortDate} from '../utils'
const n2=v=>(Number(v)||0).toFixed(2)
const n3=v=>(Number(v)||0).toFixed(3)
const PREFS_KEY='marg-print-prefs-v2'
const defaultPrefs={layout:'half-a4',itemsPerPage:20,copies:1,fontSize:10.5,fillRows:false,showDocNo:false,showPartyInfo:false,showBrands:false,showSignature:false}
function loadPrefs(){
 try{return {...defaultPrefs,...JSON.parse(localStorage.getItem(PREFS_KEY)||'{}')}}catch{return defaultPrefs}
}
const COPY_LABELS=['ORIGINAL','DUPLICATE','TRIPLICATE']
function buildChunks(lines,returns,perPage){
 const all=[]
 lines.forEach((line,idx)=>all.push({kind:'sale',idx,line}))
 if(returns.length>0){
  all.push({kind:'returnHeader'})
  returns.forEach((ret,idx)=>all.push({kind:'return',idx,ret}))
 }
 const chunks=[]
 for(let i=0;i<all.length;i+=perPage)chunks.push(all.slice(i,i+perPage))
 if(!chunks.length)chunks.push([])
 for(let i=0;i<chunks.length-1;i++){
  const cur=chunks[i]
  if(cur[cur.length-1]?.kind==='returnHeader'){
   chunks[i+1].unshift(cur.pop())
  }
 }
 return chunks
}
function EstimatePaper({doc,books,party,company,prefs}){
 const perPage=Math.max(1,Number(prefs.itemsPerPage)||20)
 const chunks=useMemo(()=>buildChunks(doc.lines||[],doc.returnLines||[],perPage),[doc.lines,doc.returnLines,perPage])
 const subTotal=(doc.salesTotal??doc.total??0)/100,crDrNote=(doc.returnsTotal||0)/100,roundOff=(doc.rounding||0)/100,grandTotal=(doc.total||0)/100
 const grandTotalWords=grandTotal<0?`Minus ${numberToWords(Math.abs(grandTotal))}`:numberToWords(grandTotal)
 const fs=Number(prefs.fontSize)||10.5
 const cellStyle={borderRight:'1px solid #000',padding:'2px 4px',verticalAlign:'top',fontSize:`${fs}px`,lineHeight:1.28}
 const copies=Math.max(1,Math.min(3,Number(prefs.copies)||1))
 const isHalf=prefs.layout==='half-a4'
 const pages=[]
 for(let c=0;c<copies;c++){
  const copyLabel=copies>1?COPY_LABELS[c]||`COPY ${c+1}`:''
  chunks.forEach((chunk,pIdx)=>{
   const isLast=pIdx===chunks.length-1
   const isVeryLast=c===copies-1&&isLast
   const padCount=prefs.fillRows?Math.max(0,perPage-chunk.length):0
   const pageSum=chunk.reduce((s,row)=>{
    if(row.kind==='sale')return s+(row.line.total||0)/100
    if(row.kind==='return')return s-(row.ret.total||0)/100
    return s
   },0)
   pages.push(
    <div key={`${c}-${pIdx}`} className={`pharma-estimate estimate-page${isHalf?' half-a4':''}${!isVeryLast?' page-break':''}`} style={{fontFamily:'Arial, Helvetica, sans-serif',color:'#000',background:'#fff',padding:'8px 12px',fontSize:`${fs+0.5}px`,lineHeight:1.3,boxSizing:'border-box',minHeight:isHalf?'134mm':'268mm',display:'flex',flexDirection:'column',justifyContent:'space-between'}}>
     <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:'11px',fontWeight:600,marginBottom:'2px',fontFamily:'Georgia, serif'}}>
       <span>{copyLabel}</span>
       <span style={{textDecoration:'underline'}}>Page No...{pIdx+1}{chunks.length>1?` of ${chunks.length}`:''}</span>
      </div>
      <div style={{border:'1.5px solid #000'}}>
       <div style={{display:'flex',borderBottom:'1px solid #000',minHeight:'42px'}}>
        <div style={{width:'44%',padding:'4px 7px',borderRight:'1px solid #000',fontSize:'10px'}}>
         {party?.name&&<><div style={{fontWeight:700,fontSize:'11px'}}>{party.name}</div>{prefs.showPartyInfo&&party.address&&<div>{party.address}</div>}{prefs.showPartyInfo&&party.phone&&<div>Ph: {party.phone}</div>}</>}
        </div>
        <div style={{width:'18%',padding:'4px',borderRight:'1px solid #000',background:'#a5f3fc',WebkitPrintColorAdjust:'exact',printColorAdjust:'exact',textAlign:'center',display:'flex',flexDirection:'column',justifyContent:'center'}}>
         <div style={{fontSize:'15px',fontWeight:800,fontFamily:'Georgia, serif',color:'#000',letterSpacing:'0.03em',lineHeight:1.1}}>ESTIMATE</div>
         <div style={{fontSize:'11px',fontWeight:700,color:'#1d4ed8',marginTop:'1px'}}>{doc.paymentMode==='Credit'?'CREDIT':'CASH'}</div>
        </div>
        <div style={{width:'38%',padding:'5px 8px',display:'flex',flexDirection:'column',justifyContent:'space-between',alignItems:'flex-end',fontSize:'10.5px',fontFamily:'Georgia, serif'}}>
         <span>Date : {formatShortDate(doc.date)}</span>
         {prefs.showDocNo&&doc.number&&<span style={{fontSize:'10px'}}>No. : {doc.number}</span>}
        </div>
       </div>
       <table style={{width:'100%',borderCollapse:'collapse',tableLayout:'fixed',background:'#fff'}}>
        <thead>
         <tr style={{borderBottom:'1px solid #000',background:'#fff',fontSize:'10px',fontWeight:700}}>
          <th style={{...cellStyle,width:'4%',textAlign:'left',background:'#fff'}}>Sn.</th>
          <th style={{...cellStyle,width:'5.5%',textAlign:'right',background:'#fff'}}>Qty.</th>
          <th style={{...cellStyle,width:'6%',textAlign:'left',background:'#fff'}}>Pack</th>
          <th style={{...cellStyle,width:'26.5%',textAlign:'left',background:'#fff'}}>Product</th>
          <th style={{...cellStyle,width:'9.5%',textAlign:'left',background:'#fff'}}>Batch</th>
          <th style={{...cellStyle,width:'5.5%',textAlign:'left',background:'#fff'}}>Exp.</th>
          <th style={{...cellStyle,width:'6%',textAlign:'left',background:'#fff'}}>HSN</th>
          <th style={{...cellStyle,width:'7.5%',textAlign:'right',background:'#fff'}}>MRP</th>
          <th style={{...cellStyle,width:'7.5%',textAlign:'right',background:'#fff'}}>Rate</th>
          <th style={{...cellStyle,width:'6%',textAlign:'right',background:'#fff'}}>Disc%</th>
          <th style={{...cellStyle,width:'7%',textAlign:'right',background:'#fff'}}>NRATE</th>
          <th style={{...cellStyle,width:'9%',textAlign:'right',borderRight:'none',background:'#fff'}}>N.Amoun</th>
         </tr>
        </thead>
        <tbody>
         {chunk.map((row,rIdx)=>{
          if(row.kind==='returnHeader'){
           return <tr key={`rh-${rIdx}`} style={{borderTop:'1px dashed #000',borderBottom:'1px dashed #000',background:'#f8fafc'}}>
            <td colSpan={12} style={{padding:'2px 5px',fontSize:'9.5px',fontWeight:700}}>RETURN ITEMS (CR/DR NOTE ADJUSTMENT)</td>
           </tr>
          }
          if(row.kind==='return'){
           const {ret,idx}=row
           const item=books.items.find(x=>x.id===ret.itemId)
           const q=Number(ret.qty)||(ret.qtyMilli||0)/1000,r=(ret.ratePaise||0)/100,amt=(ret.total||0)/100,nrate=q>0?amt/q:r
           const mrp=ret.mrp!==undefined&&ret.mrp!==''?Number(ret.mrp):ret.mrpPaise!==undefined?ret.mrpPaise/100:(item?.mrpPaise||0)/100
           return <tr key={`ret-${idx}`}>
            <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>R{idx+1}.</td>
            <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>-{q}</td>
            <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{ret.pack||item?.pack||'Nos'}</td>
            <td style={{...cellStyle,textAlign:'left',fontWeight:600,borderBottom:'none'}}>{ret.name||item?.name}</td>
            <td style={{...cellStyle,borderBottom:'none'}}>{ret.batch||item?.batch||''}</td>
            <td style={{...cellStyle,borderBottom:'none'}}>{ret.expiry||item?.expiry||''}</td>
            <td style={{...cellStyle,borderBottom:'none'}}>{ret.hsn||item?.hsn||''}</td>
            <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(mrp)}</td>
            <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n3(r)}</td>
            <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(ret.disc||0)}</td>
            <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(nrate)}</td>
            <td style={{...cellStyle,textAlign:'right',borderRight:'none',borderBottom:'none',fontWeight:600}}>-{n2(amt)}</td>
           </tr>
          }
          const {line:l,idx}=row
          const item=books.items.find(x=>x.id===l.itemId)
          const qty=Number(l.qty)||(l.qtyMilli||0)/1000,rate=(l.ratePaise||0)/100,lineAmt=(l.total||0)/100,nrate=qty>0?lineAmt/qty:rate
          const mrp=l.mrp!==undefined&&l.mrp!==''?Number(l.mrp):l.mrpPaise!==undefined?l.mrpPaise/100:(item?.mrpPaise||0)/100
          return <tr key={`s-${idx}`}>
           <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{idx+1}.</td>
           <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{qty}</td>
           <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{l.pack||item?.pack||'Nos'}</td>
           <td style={{...cellStyle,textAlign:'left',fontWeight:500,borderBottom:'none'}}>{l.name||item?.name}</td>
           <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{l.batch||item?.batch||''}</td>
           <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{l.expiry||item?.expiry||''}</td>
           <td style={{...cellStyle,textAlign:'left',borderBottom:'none'}}>{l.hsn||item?.hsn||''}</td>
           <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(mrp)}</td>
           <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n3(rate)}</td>
           <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(l.disc||0)}</td>
           <td style={{...cellStyle,textAlign:'right',borderBottom:'none'}}>{n2(nrate)}</td>
           <td style={{...cellStyle,textAlign:'right',borderRight:'none',borderBottom:'none'}}>{n2(lineAmt)}</td>
          </tr>
         })}
         {Array.from({length:padCount}).map((_,i)=><tr key={`pad-${i}`} style={{height:'17px'}}>
          {Array.from({length:12}).map((__,c)=><td key={c} style={{...cellStyle,borderRight:c===11?'none':'1px solid #000',borderBottom:'none'}}>&nbsp;</td>)}
         </tr>)}
        </tbody>
       </table>
       {isLast?<>
        {prefs.showBrands&&<div style={{borderTop:'1px solid #000',borderBottom:'1px solid #000',padding:'2px 5px',fontSize:'9.5px',fontWeight:700,letterSpacing:'0.02em'}}>HIMALAYA,ARISTO,ALKEM,FDC,CORONA,ABBOTT,REPTAKOS,RONAD,AGLOWMED,GSK,ARBRO,</div>}
        <div style={{display:'flex',borderTop:prefs.showBrands?'none':'1px solid #000',borderBottom:'1px solid #000'}}>
         <div style={{width:'64%',borderRight:'1px solid #000',padding:'4px 7px',fontSize:'9.8px'}}/>
         <div style={{width:'36%',padding:'4px 7px',display:'flex',flexDirection:'column',justifyContent:'space-between',fontSize:'10.5px'}}>
          <div>
           <div style={{display:'flex',justifyContent:'space-between',marginBottom:'2px'}}><span>SUB TOTAL</span><span>{n2(subTotal)}</span></div>
           <div style={{display:'flex',justifyContent:'space-between',marginBottom:'2px'}}><span>CR/DR NOTE</span><span>{crDrNote>0?`-${n2(crDrNote)}`:'0.00'}</span></div>
           <div style={{display:'flex',justifyContent:'space-between',marginBottom:'2px'}}><span>ROUND OFF</span><span>{n2(roundOff)}</span></div>
          </div>
          <div style={{display:'flex',justifyContent:'space-between',borderTop:'1px solid #000',paddingTop:'3px',fontWeight:800,fontSize:'11.5px'}}>
           <span>GRAND TOTAL</span><span>{n2(grandTotal)}</span>
          </div>
         </div>
        </div>
        <div style={{borderBottom:'1px solid #000',padding:'3px 6px',fontSize:'10px',fontWeight:600}}>
         <span style={{textDecoration:'underline'}}>Rs. {grandTotalWords}</span>
        </div>
        <div style={{display:'flex',minHeight:'46px'}}>
         <div style={{width:'49%',padding:'4px 7px',borderRight:'1px solid #000',fontSize:'10px'}}/>
         <div style={{width:'15%',padding:'4px 7px',borderRight:'1px solid #000',fontSize:'10px'}}/>
         <div style={{width:'36%',padding:'4px 7px',fontSize:'10px',display:'flex',flexDirection:'column',justifyContent:'space-between',textAlign:'right'}}>
          {prefs.showSignature&&<><span style={{fontWeight:700}}>For {company?.name||''}</span><span>Authorised Signatory</span></>}
         </div>
        </div>
       </>:<div style={{borderTop:'1px solid #000',padding:'5px 8px',display:'flex',justifyContent:'space-between',fontSize:'10.5px',fontWeight:700,background:'#f8fafc'}}>
        <span>Page {pIdx+1} Sub-Total: {n2(pageSum)}</span>
        <span>Continued on Page {pIdx+2}...</span>
       </div>}
      </div>
     </div>
    </div>
   )
  })
 }
 return <>{pages}</>
}
export default function PrintDocument({doc,books,back}){
 const [error,setError]=useState(''),[prefs,setPrefs]=useState(loadPrefs)
 const company=books.companies.find(c=>c.id===doc.companyId),party=books.parties.find(p=>p.id===doc.partyId)
 function updatePref(patch){
  setPrefs(prev=>{
   const next={...prev,...patch}
   try{localStorage.setItem(PREFS_KEY,JSON.stringify(next))}catch{/* ignore */}
   return next
  })
 }
 const doPrint=useCallback(()=>{if(window.desktop)window.desktop.print(books.printer).catch(e=>setError(e.message));else window.print()},[books.printer])
 const pdf=useCallback(async()=>{try{if(window.desktop)await window.desktop.pdf();else window.print()}catch(e){setError(e.message)}},[])
 useEffect(()=>{const onKey=e=>{const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();if(mod&&e.shiftKey&&k==='p'){e.preventDefault();pdf()}else if(mod&&k==='p'){e.preventDefault();doPrint()}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[doPrint,pdf])
 const isEstimate=doc.type==='Quotations/Estimates'
 return <section className="print-document"><div className="toolbar"><button title="Ctrl+P" onClick={doPrint}>Print</button><button title="Ctrl+Shift+P" onClick={pdf}>Save PDF</button><button title="Esc" onClick={back}>Back (Esc)</button>{error&&<span role="alert">{error}</span>}</div>{isEstimate&&<div className="toolbar print-options"><label>Page layout<select value={prefs.layout} onChange={e=>{updatePref({layout:e.target.value})}}><option value="half-a4">Half A4</option><option value="a4">Full A4</option></select></label><label>Items / page<span className="stepper"><button type="button" aria-label="Decrease items per page" onClick={()=>updatePref({itemsPerPage:Math.max(1,(Number(prefs.itemsPerPage)||20)-1)})}>−</button><input type="number" min={1} max={100} value={prefs.itemsPerPage} onChange={e=>updatePref({itemsPerPage:Math.max(1,Math.min(100,Number(e.target.value)||1))})}/><button type="button" aria-label="Increase items per page" onClick={()=>updatePref({itemsPerPage:Math.min(100,(Number(prefs.itemsPerPage)||20)+1)})}>+</button></span></label><label>Copies<select value={prefs.copies} onChange={e=>updatePref({copies:Number(e.target.value)})}><option value={1}>1 copy</option><option value={2}>2 (Orig + Dup)</option><option value={3}>3 (Orig + Dup + Trip)</option></select></label><label>Font size<select value={prefs.fontSize} onChange={e=>updatePref({fontSize:Number(e.target.value)})}><option value={9.5}>Compact</option><option value={10.5}>Normal</option><option value={12}>Large</option></select></label><label className="inline-check"><input type="checkbox" checked={prefs.fillRows} onChange={e=>updatePref({fillRows:e.target.checked})}/>Fill empty rows</label><label className="inline-check"><input type="checkbox" checked={prefs.showDocNo} onChange={e=>updatePref({showDocNo:e.target.checked})}/>Est. No.</label><label className="inline-check"><input type="checkbox" checked={prefs.showPartyInfo} onChange={e=>updatePref({showPartyInfo:e.target.checked})}/>Party address/phone</label><label className="inline-check"><input type="checkbox" checked={prefs.showBrands} onChange={e=>updatePref({showBrands:e.target.checked})}/>Brand strip</label><label className="inline-check"><input type="checkbox" checked={prefs.showSignature} onChange={e=>updatePref({showSignature:e.target.checked})}/>Signature</label></div>}{isEstimate?<EstimatePaper doc={doc} books={books} party={party} company={company} prefs={prefs}/>:<div className="paper"><h1>{company.name}</h1><p>{company.address}</p><p>GSTIN: {company.gstin||'Unregistered'} · State: {company.state}</p><h2>{doc.type.toUpperCase()}</h2><div className="print-meta"><div><b>{party?.name}</b><p>{party?.address}</p><p>GSTIN: {party?.gstin||'Unregistered'} · State: {party?.state}</p></div><div><b>No. {doc.number}</b><p>Date: {displayDate(doc.date)}</p>{doc.validUntil&&<p>Valid until: {displayDate(doc.validUntil)}</p>}<p>Status: {doc.status}</p></div></div><table><thead><tr>{['#','Item / Pack','HSN','Batch / Expiry','Qty','MRP ₹','Rate ₹','Disc %','GST %','Amount ₹'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{doc.lines?.map((l,i)=>{const item=books.items.find(x=>x.id===l.itemId);const mrp=l.mrp!==undefined&&l.mrp!==''?Number(l.mrp):l.mrpPaise!==undefined?l.mrpPaise/100:(item?.mrpPaise||0)/100;return <tr key={i}><td>{i+1}</td><td>{l.name||item?.name}<br/>{l.pack}</td><td>{l.hsn}</td><td>{l.batch}<br/>{displayDate(l.expiry)}</td><td>{l.qty}</td><td>{n2(mrp)}</td><td>{money(l.ratePaise)}</td><td>{l.disc}</td><td>{l.tax}</td><td className="number">{money(l.total)}</td></tr>})}</tbody></table>{!!doc.returnLines?.length&&<><h3>Return Items (credit)</h3><table><thead><tr><th>Item / Batch</th><th>Qty returned</th><th>MRP ₹</th><th>Rate ₹</th><th>Disc %</th><th>GST %</th><th>Credit ₹</th></tr></thead><tbody>{doc.returnLines.map((l,i)=>{const item=books.items.find(x=>x.id===l.itemId);const mrp=l.mrp!==undefined&&l.mrp!==''?Number(l.mrp):l.mrpPaise!==undefined?l.mrpPaise/100:(item?.mrpPaise||0)/100;return <tr key={i}><td>{l.name||item?.name} / {l.batch}</td><td>{l.qty}</td><td>{n2(mrp)}</td><td>{money(l.ratePaise)}</td><td>{l.disc}</td><td>{l.tax}</td><td>{money(l.total)}</td></tr>})}</tbody></table><p className="total">Sale value ₹{money(doc.salesTotal)} − Return credit ₹{money(doc.returnsTotal)}</p></>}<div className="total"><p>Taxable value ₹{money(doc.net||0)}</p><p>CGST ₹{money(doc.cgst||0)} · SGST ₹{money(doc.sgst||0)} · IGST ₹{money(doc.igst||0)}</p><p>Round off ₹{money(doc.rounding||0)}</p><h2>Total ₹{money(doc.total||0)}</h2></div><p>{doc.narration}</p><h3>Terms & Conditions</h3><p style={{whiteSpace:'pre-wrap'}}>{doc.terms}</p><p className="signature">For {company.name}<br/><br/><br/>Authorised signatory</p></div>}</section>
}
