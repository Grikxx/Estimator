import React,{useEffect,useRef,useState} from 'react'
import {evaluate,evaluateScientific} from './calculator'
import {money} from './money'

const STD_KEYS=[
 ['(',')','%','C'],
 ['7','8','9','/'],
 ['4','5','6','*'],
 ['1','2','3','-'],
 ['0','.','=','+']
]
const SCI_KEYS=[
 ['sin(','cos(','tan(','pi'],
 ['asin(','acos(','atan(','e'],
 ['sqrt(','cbrt(','^','!'],
 ['log(','ln(','abs(','exp('],
 ['1/','^2','ans','⌫']
]

function formatSci(val){
 if(Math.abs(val)<1e-12)return '0'
 if(Math.abs(val)>=1e12||(Math.abs(val)>0&&Math.abs(val)<1e-6))return val.toPrecision(8)
 return String(Number(val.toFixed(10)))
}

export default function PipCalculator({onClose}){
 const [expr,setExpr]=useState('')
 const [result,setResult]=useState('0.00')
 const [ans,setAns]=useState(0)
 const [error,setError]=useState('')
 const [sci,setSci]=useState(false)
 const [deg,setDeg]=useState(true)
 const [history,setHistory]=useState([])
 const [hasResult,setHasResult]=useState(false)
 const [pos,setPos]=useState(()=>({
  x:Math.max(16,(typeof window!=='undefined'?window.innerWidth:1024)-340),
  y:76
 }))
 const dragRef=useRef(null)
 const inputRef=useRef(null)
 const panelRef=useRef(null)

 useEffect(()=>{
  function onTab(e){
   if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
   const el=document.activeElement
   if(!el||panelRef.current?.contains(el))return
   const isTextInput=(el.tagName==='INPUT'&&!['checkbox','radio','button','submit','reset','file','date','datetime-local','time','month','week','color'].includes(el.type))||el.tagName==='TEXTAREA'
   if(hasResult&&isTextInput&&!el.readOnly&&!el.disabled){
    const clean=String(result||'').replace(/,/g,'').trim()
    if(!clean)return
    e.preventDefault()
    const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype
    const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set
    if(setter)setter.call(el,clean)
    else el.value=clean
    el.dispatchEvent(new Event('input',{bubbles:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
    return
   }
   let val=''
   if(isTextInput){
    val=String(el.value||'').trim()
   }else{
    val=String(window.getSelection()?.toString()||'').trim()
   }
   if(!val)return
   e.preventDefault()
   setExpr(val)
   setResult(val)
   setError('')
   setHasResult(false)
   requestAnimationFrame(()=>{
    if(inputRef.current){
     inputRef.current.focus()
     const len=val.length
     inputRef.current.setSelectionRange(len,len)
    }
   })
  }
  window.addEventListener('keydown',onTab)
  return()=>window.removeEventListener('keydown',onTab)
 },[hasResult,result])

 useEffect(()=>{
  function onMove(e){
   if(!dragRef.current)return
   const {startX,startY,origX,origY}=dragRef.current
   const w=panelRef.current?.offsetWidth||300
   const h=panelRef.current?.offsetHeight||320
   const nx=Math.max(8,Math.min(window.innerWidth-w-8,origX+(e.clientX-startX)))
   const ny=Math.max(8,Math.min(window.innerHeight-h-8,origY+(e.clientY-startY)))
   setPos({x:nx,y:ny})
  }
  function onUp(){dragRef.current=null}
  window.addEventListener('pointermove',onMove)
  window.addEventListener('pointerup',onUp)
  return()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
 },[])

 function startDrag(e){
  if(e.target.closest('button'))return
  e.preventDefault()
  dragRef.current={startX:e.clientX,startY:e.clientY,origX:pos.x,origY:pos.y}
 }

 function runEval(source=expr){
  const text=source.trim()
  if(!text){setResult('0.00');setError('');return}
  try{
   let display='',numeric=0
   try{
    const paise=evaluate(text)
    display=money(paise)
    numeric=paise/100
   }catch{
    numeric=evaluateScientific(text,{deg,ans})
    display=formatSci(numeric)
   }
   setResult(display)
   setAns(numeric)
   setHasResult(true)
   setError('')
   setHistory(h=>[{expr:text,result:display},...h.filter(x=>x.expr!==text)].slice(0,6))
  }catch(err){
   setError(err.message)
  }
 }

 function pressKey(k){
  setError('')
  if(k==='C'){setExpr('');setResult('0.00');setHasResult(false);inputRef.current?.focus();return}
  if(k==='⌫'){setExpr(s=>s.slice(0,-1));inputRef.current?.focus();return}
  if(k==='='){runEval();inputRef.current?.focus();return}
  if(k==='1/'){setExpr(s=>`1/(${s||'1'})`);inputRef.current?.focus();return}
  setExpr(s=>s+k)
  inputRef.current?.focus()
 }

 function copyResult(){
  if(navigator.clipboard)void navigator.clipboard.writeText(result).catch(()=>{})
 }

 return <div
  ref={panelRef}
  role="dialog"
  aria-label="Calculator"
  className={`pip-calc${sci?' sci':''}`}
  style={{left:pos.x,top:pos.y}}
  onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}}
 >
  <div className="pip-calc-head" onPointerDown={startDrag}>
   <span>Calculator {sci?'(Scientific)':''}</span>
   <div className="pip-calc-actions">
    {sci&&<button type="button" onClick={()=>setDeg(d=>!d)} title="Toggle Degrees / Radians">{deg?'DEG':'RAD'}</button>}
    <button type="button" onClick={()=>setSci(s=>!s)} aria-pressed={sci} title="Toggle Scientific Mode">{sci?'Mini':'Sci'}</button>
    <button type="button" onClick={onClose} aria-label="Close calculator" title="Close (Esc)">×</button>
   </div>
  </div>
  <form className="pip-calc-body" onSubmit={e=>{e.preventDefault();runEval()}}>
   <input
    ref={inputRef}
    aria-label="Expression"
    autoFocus
    placeholder="e.g. 100 * 2 + 1"
    value={expr}
    onChange={e=>setExpr(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();runEval()}}}
   />
   <div className="pip-calc-out">
    <output aria-live="polite" className={error?'error-text':''}>{error||result}</output>
    <button type="button" onClick={copyResult} title="Copy result">Copy</button>
   </div>
   <div className="pip-calc-grid">
    {sci&&<div className="pip-calc-sci">
     {SCI_KEYS.flat().map(k=><button type="button" key={k} onClick={()=>pressKey(k)}>{k}</button>)}
    </div>}
    <div className="pip-calc-std">
     {STD_KEYS.flat().map(k=><button type="button" key={k} className={k==='='?'eq':k==='C'?'clr':''} onClick={()=>pressKey(k)}>{k}</button>)}
    </div>
   </div>
   {sci&&history.length>0&&<div className="pip-calc-hist">
    {history.map((item,idx)=><button type="button" key={idx} onClick={()=>{setExpr(item.expr);setResult(item.result);setError('')}}><span>{item.expr}</span><b>= {item.result}</b></button>)}
   </div>}
  </form>
 </div>
}
