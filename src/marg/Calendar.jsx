import React,{useState} from 'react'
import {today} from './store'
import DateInput from './DateInput'
export default function Calendar(){
 const [value,setValue]=useState(today()),date=new Date(value+'T12:00:00Z'),year=date.getUTCFullYear(),month=date.getUTCMonth(),days=new Date(Date.UTC(year,month+1,0)).getUTCDate(),offset=new Date(Date.UTC(year,month,1)).getUTCDay()
 function move(n){const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);setValue(d.toISOString().slice(0,10))}
 function changeMonth(n){setValue(new Date(Date.UTC(year,month+n,1,12)).toISOString().slice(0,10))}
 return <section><div className="toolbar"><button onClick={()=>changeMonth(-1)}>Previous month</button><label>Date<DateInput aria-label="Calendar date" value={value} onChange={v=>{if(v)setValue(v)}}/></label><button onClick={()=>changeMonth(1)}>Next month</button><button onClick={()=>setValue(today())}>Today</button></div><h3>{date.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})}</h3><table className="calendar"><thead><tr>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{Array.from({length:Math.ceil((offset+days)/7)},(_,week)=><tr key={week}>{Array.from({length:7},(_,day)=>{const n=week*7+day-offset+1;return <td key={day}>{n>0&&n<=days&&<button aria-pressed={n===date.getUTCDate()} onClick={()=>move(n-date.getUTCDate())} onKeyDown={e=>{const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];if(delta){e.preventDefault();move(delta)}}}>{n}</button>}</td>})}</tr>)}</tbody></table><p>Arrow keys move selected date.</p></section>
}
