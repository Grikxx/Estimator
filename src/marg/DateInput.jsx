import React,{useRef,useState} from 'react'
import {displayDate} from './money'

function parseDateInput(raw){
 const s=String(raw||'').trim()
 if(!s)return ''
 let iso=''
 if(/^\d{4}-\d{2}-\d{2}$/.test(s)){
  iso=s
 }else{
  const m=/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s)
  if(!m)return null
  iso=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`
 }
 const dt=new Date(iso+'T12:00:00Z')
 if(Number.isNaN(dt.getTime())||dt.toISOString().slice(0,10)!==iso)return null
 return iso
}

export default function DateInput({value='',onChange,name,required,placeholder='DD/MM/YYYY','aria-label':ariaLabel}){
 const [draft,setDraft]=useState(null)
 const pickerRef=useRef(null)
 const text=draft??displayDate(value)

 function handleText(e){
  const v=e.target.value
  setDraft(v)
  if(!v.trim()){if(!required&&onChange)onChange('');return}
  const iso=parseDateInput(v)
  if(iso&&onChange)onChange(iso)
 }

 function handleBlur(){
  setDraft(null)
 }

 return <span className="date-input">
  {name&&<input type="hidden" name={name} value={value||''}/>}
  <input
   type="text"
   inputMode="numeric"
   aria-label={ariaLabel}
   placeholder={placeholder}
   required={required}
   value={text}
   onChange={handleText}
   onBlur={handleBlur}
  />
  <input
   ref={pickerRef}
   type="date"
   tabIndex={-1}
   aria-hidden="true"
   value={/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value:''}
   onChange={e=>{if(e.target.value&&onChange){onChange(e.target.value);setDraft(null)}}}
   className="date-native"
  />
  <button
   type="button"
   tabIndex={-1}
   aria-label="Open calendar"
   className="date-btn"
   onClick={()=>{if(pickerRef.current?.showPicker)pickerRef.current.showPicker();else pickerRef.current?.click()}}
  >📅</button>
 </span>
}
