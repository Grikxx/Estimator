import React,{useEffect,useRef,useState} from 'react'
import {keyboard,keymap} from './keymap'
import {menus,homeButtons,aliases,access,utilityNames} from './menus'
import {mirrorBooks,readBooks,writeBooks} from './store'
import {acquirePortalLock,loadPortalConfig,logoutFromPortal,pushPortalBooks,releasePortalLock,saveLocalAutoBackup,subscribePortalEvents} from './lanClient'
import {Login,CompanySelect} from './Session'
import Masters from './Masters'
import Documents from './Documents'
import Reports from './Reports'
import Gst from './Gst'
import Utilities from './Utilities'
import PipCalculator from './PipCalculator'
import FinancialYear from './FinancialYear'
import {carryForwardFy,hasPendingCarryForward,needsNewYearRollover} from './fy'
import {reportNames} from './reports'
import {tradeTypes,cashTypes} from './engine'
import {masterTypes} from './masters'

export default function App(){
 const initialCfg=loadPortalConfig()
 const [screen,setScreen]=useState('Home'),[menu,setMenu]=useState(''),[recent,setRecent]=useState([])
 const [books,setBooks]=useState(null),[user,setUser]=useState(initialCfg.lastUser||'Local'),[now,setNow]=useState(new Date()),[error,setError]=useState('')
 const [locked,setLocked]=useState(Boolean(initialCfg.requireLogin||initialCfg.mode==='host'||initialCfg.mode==='client'))
 const [canCancelLogin,setCanCancelLogin]=useState(false)
 const [portal,setPortal]=useState({mode:'local',url:'',token:'',deviceName:initialCfg.deviceName||'',portalName:'',status:'offline',clients:[],addresses:[]})
 const [docLocks,setDocLocks]=useState([])
 const [syncNotice,setSyncNotice]=useState(''),[calcOpen,setCalcOpen]=useState(false)
 const [hostRunningLocal,setHostRunningLocal]=useState(false)
 const booksRef=useRef(books)
 const [clientId]=useState(()=>crypto.randomUUID())
 useEffect(()=>{booksRef.current=books},[books])

 const lockApi=(portal.mode!=='local'&&portal.url)?{
  acquire:(docId,docNumber)=>acquirePortalLock(portal.url,portal.token,{docId,docNumber,deviceName:portal.deviceName,clientId}),
  release:docId=>releasePortalLock(portal.url,portal.token,{docId,deviceName:portal.deviceName,clientId})
 }:null

 useEffect(()=>{
  if(!window.desktop?.lan?.hostStatus)return
  window.desktop.lan.hostStatus().then(s=>{
   if(s?.running)setHostRunningLocal(true)
  }).catch(()=>{})
 },[])

 const company=books?.companies.find(x=>x.id===books.settings.companyId)?.name||'',fy=books?.settings.fy||''
 const pendingCarry=books?hasPendingCarryForward(books,books.settings.companyId,fy):null
 const rollover=books?needsNewYearRollover(books):null

 async function save(next){
  if(portal.mode!=='local'&&portal.url){
   try{
    const res=await pushPortalBooks(portal.url,portal.token,next,portal.deviceName,clientId)
    await mirrorBooks(res.books)
    await saveLocalAutoBackup(res.books)
    setBooks(res.books)
    return res.books
   }catch(err){
    if(err.status===409&&err.data?.books){
     await mirrorBooks(err.data.books)
     await saveLocalAutoBackup(err.data.books)
     setBooks(err.data.books)
     setSyncNotice(`Auto-synced latest data (Rev ${err.data.books.revision||0}) — please press Save again`)
    }
    throw err
   }
  }
  const saved=await writeBooks(next)
  await saveLocalAutoBackup(saved)
  setBooks(saved)
  return saved
 }

 useEffect(()=>{
  readBooks().then(async b=>{
   setBooks(b)
   void saveLocalAutoBackup(b)
   if(window.desktop?.lan){
    const cfg=loadPortalConfig()
    if(cfg.mode==='host'&&!cfg.explicitLocal){
     try{
      const status=await window.desktop.lan.hostStatus()
      if(status?.running){
       setHostRunningLocal(true)
      }else{
       const started=await window.desktop.lan.hostStart({port:Number(cfg.port)||47821,name:cfg.portalName||'Office LAN Portal',seedState:b})
       if(started?.running)setHostRunningLocal(true)
      }
     }catch{/* ignore auto-start error on boot */}
    }
   }
  }).catch(e=>setError(e.message))
 },[])

 useEffect(()=>{
  if(locked||portal.mode==='local'||!portal.url)return
  const unsubscribe=subscribePortalEvents(portal.url,portal.token,portal.deviceName,clientId,{
   onStatus:status=>setPortal(p=>({...p,status})),
   onClients:clients=>setPortal(p=>({...p,clients})),
   onLocks:locks=>setDocLocks(Array.isArray(locks)?locks:[]),
   onUpdate:async payload=>{
    const incoming=payload?.books
    if(!incoming)return
    if((incoming.revision||0)<=(booksRef.current?.revision||0))return
    await mirrorBooks(incoming)
    await saveLocalAutoBackup(incoming)
    setBooks(incoming)
    setSyncNotice(`Auto-synced from ${payload.device||'LAN'} (${payload.by||'Staff'})`)
   }
  })
  return unsubscribe
 },[locked,portal.mode,portal.url,portal.token,portal.deviceName,clientId])

 useEffect(()=>{
  if(!syncNotice)return
  const t=setTimeout(()=>setSyncNotice(''),5000)
  return()=>clearTimeout(t)
 },[syncNotice])

 function canLeave(){return !document.querySelector('form[data-dirty="true"]')||window.confirm('You have unsaved changes. Leave without saving?')}
 function open(name){if(locked)return;name=aliases[name]||name;if(name==='Calculator'){setMenu('');setCalcOpen(v=>!v);return}if(!canLeave())return;setMenu('');setScreen(name);setRecent(r=>[name,...r.filter(x=>x!==name)].slice(0,8))}
 function back(){if(locked)return;if(calcOpen){setCalcOpen(false);return}if(menu){setMenu('');return}if(!canLeave())return;const e=new Event('marg-back',{cancelable:true});if(!window.dispatchEvent(e))return;if(menu)setMenu('');else setScreen('Home')}

 useEffect(()=>{
  const warn=e=>{e.preventDefault();e.returnValue=''}
  const onUnload=()=>{
   if(portal.url&&portal.token&&navigator.sendBeacon){
    navigator.sendBeacon(`${portal.url}/api/logout?token=${encodeURIComponent(portal.token)}`)
   }
  }
  window.addEventListener('beforeunload',warn)
  window.addEventListener('unload',onUnload)
  return()=>{window.removeEventListener('beforeunload',warn);window.removeEventListener('unload',onUnload)}
 },[portal.url,portal.token])
 useEffect(()=>{
  if(locked){
   const onEsc=e=>{
    if(e.key==='Escape'&&(canCancelLogin||(portal.mode==='local'&&!(books?.users?.length)))){
     e.preventDefault()
     setLocked(false)
     setCanCancelLogin(false)
    }
   }
   window.addEventListener('keydown',onEsc)
   return()=>window.removeEventListener('keydown',onEsc)
  }
  const handle=e=>{
   if(e.target.closest('.pip-calc')){
    if(e.key==='Escape'){e.preventDefault();setCalcOpen(false)}
    else if(e.key==='F12'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();setCalcOpen(false)}
    return
   }
   if(e.target.closest('nav')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault()
    const names=Object.keys(menus),current=menu||e.target.textContent,index=names.indexOf(current),next=names[(index+(e.key==='ArrowRight'?1:-1)+names.length)%names.length]
    setMenu(next);return
   }
   if(e.altKey&&!e.ctrlKey&&!keymap['Alt+'+e.key.toLowerCase()]){
    const match=Object.keys(menus).find(n=>access[n]===e.key.toLowerCase())
    if(match){e.preventDefault();setMenu(match);return}
   }
   keyboard(e,open,back)
  }
  window.addEventListener('keydown',handle)
  return()=>window.removeEventListener('keydown',handle)
 })
 useEffect(()=>{if(menu)document.querySelector('[role=menu] button')?.focus()},[menu])
 useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(t)},[])

 async function handlePortalLogin(info){
  if(portal.url&&portal.token&&portal.token!==info.token){
   void logoutFromPortal(portal.url,portal.token)
  }
  await mirrorBooks(info.books)
  await saveLocalAutoBackup(info.books)
  setBooks(info.books)
  setUser(info.user.name)
  setPortal({
   mode:info.mode,
   url:info.url,
   token:info.token,
   deviceName:info.deviceName,
   portalName:info.portalName,
   status:'connecting',
   clients:info.clients||[],
   addresses:info.addresses||[]
  })
  setDocLocks(Array.isArray(info.locks)?info.locks:[])
  setHostRunningLocal(info.mode==='host')
  setSyncNotice(`Logged in to ${info.portalName} (Rev ${info.books?.revision||0})`)
  setLocked(false)
  setCanCancelLogin(false)
  setScreen('Home')
 }

 function handleLocalLogin(name){
  if(portal.url&&portal.token){
   void logoutFromPortal(portal.url,portal.token)
  }
  setPortal({mode:'local',url:'',token:'',deviceName:'',portalName:'',status:'offline',clients:[],addresses:[]})
  setDocLocks([])
  setUser(name)
  setLocked(false)
  setCanCancelLogin(false)
  setScreen('Home')
 }

 async function handleStopHost(){
  setHostRunningLocal(false)
  setDocLocks([])
  setPortal({mode:'local',url:'',token:'',deviceName:'',portalName:'',status:'offline',clients:[],addresses:[]})
 }

 if(!books)return <section>{error||'Loading local books…'}</section>

 if(locked){
  return <div className="shell">
   <header><b>Estimator</b><span>Portal Login · {portal.mode==='local'?'Local':portal.portalName||'LAN'}</span></header>
   <main><div className="title">Login & LAN Portal</div><Login books={books} save={save} portal={portal} clientId={clientId} onPortalLogin={handlePortalLogin} onLocalLogin={handleLocalLogin} onStopHost={handleStopHost} back={(canCancelLogin||(portal.mode==='local'&&!(books?.users?.length)))?()=>{setLocked(false);setCanCancelLogin(false)}:null} locked={!canCancelLogin}/></main>
  </div>
 }

 const lanLabel=portal.mode==='local'
  ?(hostRunningLocal?'LAN Host: Auto-Active':'Local')
  :`LAN: ${portal.status==='live'?(portal.mode==='host'?`Live Host (${portal.clients.length})`:'Live'):portal.status}`

 return <div className="shell">
  <header>
   <b>Estimator</b>
   <div className="header-actions">
    <span className="status-pill" title={syncNotice||'Connection status'}>{syncNotice||lanLabel}</span>
    <span>{company} | {user} | <button type="button" onClick={()=>open('Financial Years')} title="Switch or Carry Forward Financial Year">FY {fy}</button></span>
    <button type="button" onClick={()=>{setCanCancelLogin(true);setLocked(true)}}>Switch / Login</button>
   </div>
  </header>
  <nav aria-label="Main menu">{Object.entries(menus).map(([name,entries])=><div className="menu" key={name}>
   <button onClick={()=>setMenu(menu===name?'':name)} aria-expanded={menu===name}>{name.slice(0,name.toLowerCase().indexOf(access[name]))}<u>{name[name.toLowerCase().indexOf(access[name])]}</u>{name.slice(name.toLowerCase().indexOf(access[name])+1)}</button>
   {menu===name&&<div role="menu" className="dropdown">{entries.map(item=><button role="menuitem" key={item} onClick={()=>open(item)}>{item}<small>{Object.keys(keymap).find(k=>keymap[k]===item)||''}</small></button>)}</div>}</div>)}</nav>
  <main>
   {pendingCarry&&<div className="sync-banner" role="alert">
    <span>Changes detected in <b>FY {pendingCarry.fromFy}</b> since last carry forward. Carry forward updated data to <b>FY {pendingCarry.toFy}</b>?</span>
    <div><button type="button" onClick={async()=>{await save(carryForwardFy(books,pendingCarry.fromFy,pendingCarry.toFy,{switchTo:false}));setSyncNotice(`Carried forward ${pendingCarry.fromFy} → ${pendingCarry.toFy}`)}}>Carry Forward Now</button> <button type="button" onClick={()=>open('Financial Years')}>Review</button></div>
   </div>}
   {rollover&&!pendingCarry&&<div className="sync-banner" role="status">
    <span>New financial year <b>{rollover.toFy}</b> started on 1st April. Carry forward closing balances &amp; stock from <b>{rollover.fromFy}</b>?</span>
    <div><button type="button" onClick={async()=>{await save(carryForwardFy(books,rollover.fromFy,rollover.toFy,{switchTo:true}));setSyncNotice(`Opened FY ${rollover.toFy}`)}}>Start &amp; Carry Forward</button> <button type="button" onClick={()=>open('Financial Years')}>Financial Years</button></div>
   </div>}
   <div className="title">{screen}</div>
   {screen==='Home'?<div className="home"><section><h3>Most viewed reports</h3>{['Stock Status','Outstandings','Sale Register','Quotations/Estimates'].map(x=><p key={x}><button onClick={()=>open(x)}>{x}</button></p>)}<h3>Recently viewed reports</h3>{recent.map(x=><p key={x}><button onClick={()=>open(x)}>{x}</button></p>)}<article className="company"><h1>{company}</h1><p>{books.companies.find(c=>c.id===books.settings.companyId)?.address||'Address not configured'}</p><p>{now.toLocaleDateString('en-GB')} {now.toLocaleTimeString('en-IN')}</p><p>Financial year: {fy} (April – March)</p></article></section><aside role="menu" aria-label="Home actions">{homeButtons.map(x=><button key={x} onClick={()=>open(x)}>{x}</button>)}</aside></div>:
   screen==='Change Company'?<CompanySelect books={books} save={save} back={back}/>:
   screen==='Financial Years'?<FinancialYear books={books} save={save} back={back}/>:
   (screen==='Change User'||screen==='LAN Portal')?<Login books={books} save={save} portal={portal} clientId={clientId} onPortalLogin={handlePortalLogin} onLocalLogin={name=>{setUser(name);back()}} onStopHost={handleStopHost} back={back}/>:
   utilityNames.includes(screen)?<Utilities key={screen} screen={screen} books={books} save={save}/>:
   ['GSTR-1','GSTR-3B','e-Way Data Sheet'].includes(screen)?<Gst key={`${screen}:${fy}`} screen={screen} books={books} save={save}/>:
   reportNames.includes(screen)?<Reports key={`${screen}:${fy}`} screen={screen} books={books}/>:
   [...tradeTypes,...cashTypes,'Modify Bill','Quotations/Estimates'].includes(screen)?<Documents key={`${screen}:${fy}`} screen={screen} books={books} save={save} locks={docLocks} portalClientId={clientId} lockApi={lockApi}/>:
   masterTypes[screen]?<Masters key={screen} screen={screen} books={books} save={save}/>:
   screen==='Exit'?<section><p>Are you sure you want to exit Estimator?</p><button onClick={()=>window.close()}>Exit</button><button onClick={back}>Cancel</button></section>:
   <section><p>Not available</p><button onClick={back} autoFocus>Back (Esc)</button></section>}
  </main>
  <footer>F1 Company | Ctrl+I Items | Ctrl+L Parties | Alt+E Estimates | Ctrl+S Save | * Return row (estimate) | Enter Next/Confirm | Arrows Navigate | Esc Back</footer>
  {calcOpen&&<PipCalculator onClose={()=>setCalcOpen(false)}/>}
 </div>
}
