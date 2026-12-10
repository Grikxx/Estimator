import React,{useEffect,useRef,useState} from 'react'
export default function Picker({label,rows,value,onChange,placeholder,emptyLabel}){
 const name=r=>[r.code,r.name,r.batch].filter(Boolean).join(' · ')
 const [query,setQuery]=useState(null),[index,setIndex]=useState(0),[show,setShow]=useState(false)
 const listRef=useRef(null)
 const selected=value?rows.find(r=>r.id===value):null,text=query??(selected?name(selected):'')
 const allRows=emptyLabel?[{id:'',name:emptyLabel},...rows]:rows
 const matches=allRows.filter(r=>name(r).toLowerCase().includes((query||'').toLowerCase())).slice(0,100)
 useEffect(()=>{if(show&&listRef.current)listRef.current.children[index]?.scrollIntoView({block:'nearest'})},[index,show])
 function choose(r){onChange(r.id);setQuery(null);setShow(false)}
 return <label className="picker">{label}<input role="combobox" aria-expanded={show} aria-autocomplete="list" aria-label={label} placeholder={placeholder} value={text} onFocus={()=>{setShow(true);setQuery('')}} onBlur={()=>setTimeout(()=>{setShow(false);setQuery(null)},150)} onChange={e=>{const v=e.target.value;setQuery(v);setIndex(0);setShow(true);if(emptyLabel&&v==='')onChange('')}} onKeyDown={e=>{if(show&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='Enter'){if(matches[index])choose(matches[index])}else setIndex(i=>(i+(e.key==='ArrowDown'?1:-1)+matches.length)%Math.max(matches.length,1))}}}/>{show&&<div ref={listRef} role="listbox" className="choices" onMouseDown={e=>e.preventDefault()}>{matches.map((r,i)=><button type="button" role="option" aria-selected={i===index} className={i===index?'selected':''} key={r.id} onMouseDown={e=>{e.preventDefault();choose(r)}}>{name(r)}</button>)}{!matches.length&&<p>No matches</p>}</div>}</label>
}
