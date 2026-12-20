import React,{useEffect,useRef,useState} from 'react'
export default function Picker({label,rows,value,onChange,placeholder,emptyLabel,onCreate}){
 const name=r=>[r.code,r.name,r.batch].filter(Boolean).join(' · ')
 const [query,setQuery]=useState(null),[index,setIndex]=useState(0),[show,setShow]=useState(false)
 const listRef=useRef(null),blurTimer=useRef(null)
 const selected=value?rows.find(r=>r.id===value):null,text=query??(selected?name(selected):'')
 const allRows=emptyLabel?[{id:'',name:emptyLabel},...rows]:rows
 const q=(query||'').trim().toLowerCase()
 const matches=allRows
  .filter(r=>name(r).toLowerCase().includes(q))
  .sort((a,b)=>{
   if(!q)return 0
   const rank=r=>{
    const rn=(r.name||'').toLowerCase(),fn=name(r).toLowerCase()
    if(rn.startsWith(q))return 0
    if(fn.startsWith(q))return 1
    const clean=rn.replace(/^[^a-z0-9]+/,'')
    if(clean.startsWith(q))return 2
    if(rn.split(/\s+/).some(w=>w.startsWith(q)))return 3
    return 4
   }
   return rank(a)-rank(b)
  })
  .slice(0,100)
 const trimmed=(query||'').trim()
 const canCreate=Boolean(onCreate&&trimmed&&!allRows.some(r=>(r.name||'').toLowerCase()===trimmed.toLowerCase()))
 const total=matches.length+(canCreate?1:0)
 useEffect(()=>{if(show&&listRef.current)listRef.current.children[index]?.scrollIntoView({block:'nearest'})},[index,show])
 function choose(r){onChange(r.id);setQuery(null);setShow(false)}
 function triggerCreate(){setShow(false);setQuery(null);onCreate(trimmed)}
 return <label className="picker">{label}<input role="combobox" aria-expanded={show} aria-autocomplete="list" aria-label={label} placeholder={placeholder} value={text} onFocus={e=>{clearTimeout(blurTimer.current);if(!value){setShow(true);setQuery('');setIndex(0)}else{setShow(false);setQuery(null);e.target.dataset.justFocused='1';e.target.select()}}} onMouseUp={e=>{if(e.target.dataset.justFocused){delete e.target.dataset.justFocused;e.preventDefault()}}} onBlur={e=>{delete e.target.dataset.justFocused;blurTimer.current=setTimeout(()=>{setShow(false);setQuery(null)},150)}} onChange={e=>{delete e.target.dataset.justFocused;const v=e.target.value;setQuery(v);setIndex(0);setShow(true);if(emptyLabel&&v==='')onChange('')}} onKeyDown={e=>{if(!show&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopPropagation();const cur=value?matches.findIndex(r=>r.id===value):-1;setShow(true);setIndex(cur>=0?cur:0);return}if(show&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='Enter'){if(index<matches.length&&matches[index])choose(matches[index]);else if(canCreate&&index===matches.length)triggerCreate();else setShow(false)}else if(total>0)setIndex(i=>(i+(e.key==='ArrowDown'?1:-1)+total)%total)}}}/>{show&&<div ref={listRef} role="listbox" className="choices" onMouseDown={e=>e.preventDefault()}>{matches.map((r,i)=><button type="button" role="option" aria-selected={i===index} className={i===index?'selected':''} key={r.id} onMouseDown={e=>{e.preventDefault();choose(r)}}>{name(r)}</button>)}{canCreate&&<button type="button" role="option" aria-selected={index===matches.length} className={index===matches.length?'selected':''} onMouseDown={e=>{e.preventDefault();triggerCreate()}}>+ Create "{trimmed}"</button>}{!matches.length&&!canCreate&&<p>No matches</p>}</div>}</label>
}
