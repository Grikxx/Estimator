import React, { useEffect, useRef } from 'react'
import Picker from './Picker'
import {decimal,fixed,money} from './money'
import {blankLine} from './line.js'
function validCell(key,val){
 try{
  const n=decimal(val,key==='qty'?3:2)
  if(key==='qty')return n>0
  if(key==='rate'||key==='mrp')return n>=0
  return n>=0&&n<=10000
 }catch{return false}
}
export default function ItemGrid({lines,setLines,items,purchase,totals,prefix='',onCreateItem,defaultTax}){
 const ref=useRef(null),clickAdded=useRef(false),prevCell=useRef(null)
 function update(index,patch){setLines(lines.map((r,i)=>i===index?{...r,...patch}:r))}
 function addRow(){clickAdded.current=true;setLines([...lines,blankLine(defaultTax!==undefined&&defaultTax!==''?defaultTax:'0')])}
 useEffect(()=>{if(clickAdded.current){clickAdded.current=false;const fields=ref.current?.querySelectorAll(`[aria-label^="${prefix}Item "]`);fields?.[fields.length-1]?.focus()}},[lines.length,prefix])
 return <div ref={ref} data-grid onKeyDown={e=>{if(e.ctrlKey&&e.key==='Delete'){e.preventDefault();e.stopPropagation();const index=Number(e.target.closest('tr')?.dataset.index);if(Number.isInteger(index))setLines(lines.filter((_,i)=>i!==index));return}if(e.key==='Enter'&&e.target.tagName==='INPUT'&&!e.defaultPrevented){const row=e.target.closest('tr'),inputs=row?[...row.querySelectorAll('input')]:[];if(inputs.length&&inputs.indexOf(e.target)===inputs.length-1){e.preventDefault();e.stopPropagation();if(row.nextElementSibling)row.nextElementSibling.querySelector('input')?.focus();else addRow();return}}if(['ArrowUp','ArrowDown'].includes(e.key)&&e.target.tagName==='INPUT'&&!e.defaultPrevented){e.preventDefault();const row=e.target.closest('tr'),col=[...row.querySelectorAll('input')].indexOf(e.target),next=e.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling;next?.querySelectorAll('input')[col]?.focus()}}}>
 <table><thead><tr><th style={{width:'30%'}}>Item / Batch</th><th>Expiry</th><th>Qty</th><th>Rate ₹</th><th>Disc %</th><th>MRP ₹</th><th>Amount ₹</th><th></th></tr></thead><tbody>{lines.map((line,i)=>{const item=items.find(x=>x.id===line.itemId);return <tr key={i} data-index={i}><td><Picker label={`${prefix}Item ${i+1}`} rows={items} value={line.itemId} onCreate={onCreateItem?name=>onCreateItem(i,name):undefined} onChange={id=>{const item=items.find(x=>x.id===id);update(i,{itemId:id,rate:fixed(item[purchase?'costPaise':'ratePaise']||0),mrp:fixed(item.mrpPaise||0),tax:defaultTax!==undefined&&defaultTax!==''?defaultTax:(item.tax||'0'),disc:item.returnDisc||'0',name:item.name,batch:item.batch,hsn:item.hsn,pack:item.pack,expiry:item.expiry})}}/></td><td>{item?.expiry?.split('-').reverse().join('/')||'—'}</td>{['qty','rate','disc','mrp'].map(key=>{const val=key==='mrp'?(line.mrp??fixed(item?.mrpPaise||0)):line[key];return <td key={key}><input aria-label={`${prefix}${key} ${i+1}`} inputMode="decimal" value={val} onFocus={e=>{prevCell.current={id:`${i}:${key}`,value:val};e.target.dataset.justFocused='1';e.target.select()}} onMouseUp={e=>{if(e.target.dataset.justFocused){delete e.target.dataset.justFocused;e.preventDefault()}}} onBlur={e=>{delete e.target.dataset.justFocused;if(prevCell.current?.id===`${i}:${key}`&&!validCell(key,e.target.value))update(i,{[key]:prevCell.current.value})}} onChange={e=>{delete e.target.dataset.justFocused;update(i,{[key]:e.target.value})}}/></td>})}<td className="number">{totals?.lines[i]?money(totals.lines[i].total):'—'}</td><td><button type="button" tabIndex={-1} aria-label={`${prefix}Delete row ${i+1}`} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation()}}} onClick={()=>setLines(lines.filter((_,n)=>n!==i))}>×</button></td></tr>})}</tbody></table>{!prefix&&<button type="button" tabIndex={-1} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation()}}} onClick={addRow}>Insert row (Ins)</button>}<small> Enter: next cell / next row · End: Save · Ctrl+Delete: remove row · ↑↓: same column</small>
 </div>
}
