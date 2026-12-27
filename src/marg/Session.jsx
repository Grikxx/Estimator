import React,{useEffect,useState} from 'react'
import {createUserRecord,verifyUserPassword} from './store'
import {loadPortalConfig,loginToPortal,normalizeServerUrl,probeServer,savePortalConfig} from './lanClient'

export function Login({books,save,portal,clientId='',onPortalLogin,onLocalLogin,onStopHost,back,locked}){
 const initialCfg=loadPortalConfig()
 const hasDesktopLan=Boolean(window.desktop?.lan)
 const initialMode=(portal?.mode&&portal.mode!=='local')?portal.mode:(initialCfg.mode||(hasDesktopLan?'host':'local'))
 const [mode,setMode]=useState(initialMode)
 const [serverUrl,setServerUrl]=useState(portal?.url||initialCfg.serverUrl||'')
 const [port,setPort]=useState(String(initialCfg.port||47821))
 const [portalName,setPortalName]=useState(initialCfg.portalName||'Office LAN Portal')
 const [deviceName,setDeviceName]=useState(initialCfg.deviceName||'')
 const [username,setUsername]=useState(initialCfg.lastUser||'')
 const [password,setPassword]=useState('')
 const [confirm,setConfirm]=useState('')
 const [requireLogin,setRequireLogin]=useState(Boolean(initialCfg.requireLogin))
 const [probeInfo,setProbeInfo]=useState(null)
 const [hostInfo,setHostInfo]=useState(null)
 const [backupInfo,setBackupInfo]=useState(null)
 const [status,setStatus]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)

 // Staff management state (when logged in)
 const [newUser,setNewUser]=useState('')
 const [newPass,setNewPass]=useState('')
 const [newRole,setNewRole]=useState('staff')
 const [userMsg,setUserMsg]=useState('')

 useEffect(()=>{
  if(!hasDesktopLan)return
  if(!deviceName){
   window.desktop.lan.deviceInfo().then(d=>{if(d?.hostname)setDeviceName(d.hostname)}).catch(()=>{})
  }
  const refresh=()=>{
   window.desktop.lan.hostStatus().then(s=>{
    if(s?.running){
     setHostInfo(s)
     setStatus(prev=>prev||`LAN Server running automatically on port ${s.port}.`)
    }
   }).catch(()=>{})
  }
  refresh()
  const timer=setInterval(refresh,5000)
  window.desktop.lan.backupInfo().then(setBackupInfo).catch(()=>{})
  return()=>clearInterval(timer)
 },[hasDesktopLan,deviceName])

 useEffect(()=>{
  if(mode!=='client'||!serverUrl.trim())return
  let cancelled=false
  probeServer(serverUrl).then(info=>{
   if(cancelled)return
   setProbeInfo(info)
   setStatus(`Connected to "${info.portalName}" on ${info.hostName} (Rev ${info.revision})`)
  }).catch(()=>{/* leave silent until user edits or clicks Test */})
  return()=>{cancelled=true}
 },[mode,serverUrl])

 const needsAdminSetup=mode==='client'
  ?(probeInfo&&!probeInfo.hasUsers)
  :mode==='host'
   ?(hostInfo?!hostInfo.hasUsers:!(books?.users?.length))
   :!(books?.users?.length)

 async function handleTestClient(){
  setError('');setStatus('Checking LAN server...')
  try{
   const info=await probeServer(serverUrl)
   setProbeInfo(info)
   setStatus(`Connected to "${info.portalName}" on ${info.hostName} (Rev ${info.revision})`)
  }catch(e){
   setProbeInfo(null)
   setError(e.message)
   setStatus('')
  }
 }

 async function handleStartHostOnly(){
  if(!hasDesktopLan){setError('Hosting LAN server requires the Desktop (Electron) app.');return}
  setError('');setStatus('Starting LAN server...');setBusy(true)
  try{
   const info=await window.desktop.lan.hostStart({port:Number(port)||47821,name:portalName,seedState:books})
   setHostInfo(info)
   setStatus(`LAN Server running on port ${info.port}. Share the URL below with other office computers.`)
  }catch(e){
   setError(e.message)
   setStatus('')
  }finally{
   setBusy(false)
  }
 }

 async function handleStopHost(){
  if(!hasDesktopLan)return
  setBusy(true)
  try{
   await window.desktop.lan.hostStop()
   setHostInfo(null)
   await onStopHost?.()
   setMode('local')
   savePortalConfig({...loadPortalConfig(),mode:'local',explicitLocal:true,requireLogin:false})
   setStatus('LAN server stopped. Switched to Standalone mode.')
  }catch(e){
   setError(e.message)
  }finally{
   setBusy(false)
  }
 }

 async function handleSubmit(e){
  e.preventDefault()
  setError('');setStatus('')
  const cleanUser=username.trim()
  const dev=(deviceName||'Workstation').trim()

  if(mode==='local'){
   if(!(books?.users?.length)&&!cleanUser){
    // Allow quick local switch if no users configured
    savePortalConfig({...loadPortalConfig(),mode:'local',explicitLocal:true,deviceName:dev,requireLogin:false})
    onLocalLogin?.('Local')
    return
   }
   if(needsAdminSetup){
    if(password.length<4){setError('Password must be at least 4 characters');return}
    if(password!==confirm){setError('Passwords do not match');return}
    setBusy(true)
    try{
     const admin=await createUserRecord({name:cleanUser,password,role:'admin'})
     await save({...books,users:[admin]})
     savePortalConfig({...loadPortalConfig(),mode:'local',explicitLocal:true,lastUser:admin.name,deviceName:dev,requireLogin})
     onLocalLogin?.(admin.name)
    }catch(err){setError(err.message)}finally{setBusy(false)}
    return
   }
   const found=(books?.users||[]).find(u=>u.name.toLowerCase()===cleanUser.toLowerCase())
   if(!found||!(await verifyUserPassword(found,password))){
    setError('Invalid username or password')
    return
   }
   savePortalConfig({...loadPortalConfig(),mode:'local',explicitLocal:true,lastUser:found.name,deviceName:dev,requireLogin})
   onLocalLogin?.(found.name)
   return
  }

  // Host or Client LAN mode
  if(!cleanUser){setError('Username is required');return}
  if(needsAdminSetup){
   if(password.length<4){setError('Password must be at least 4 characters');return}
   if(password!==confirm){setError('Passwords do not match');return}
  }else if(!password){
   setError('Password is required');return
  }

  setBusy(true)
  try{
   let targetUrl=normalizeServerUrl(serverUrl)
   let startedHost=null
   if(mode==='host'){
    if(!hasDesktopLan)throw Error('Hosting LAN server requires the Desktop (Electron) app.')
    startedHost=await window.desktop.lan.hostStart({port:Number(port)||47821,name:portalName,seedState:books})
    setHostInfo(startedHost)
    targetUrl=startedHost.localUrl
   }else{
    if(!targetUrl)throw Error('Enter the Host PC address, e.g. http://192.168.1.50:47821')
   }

   const res=await loginToPortal({url:targetUrl,username:cleanUser,password,deviceName:dev,clientId})
   savePortalConfig({
    mode,
    explicitLocal:false,
    serverUrl:mode==='client'?targetUrl:'',
    port:Number(port)||47821,
    portalName:res.portalName||portalName,
    requireLogin:true,
    lastUser:res.user.name,
    deviceName:dev
   })
   await onPortalLogin?.({
    mode,
    url:targetUrl,
    token:res.token,
    user:res.user,
    books:res.books,
    deviceName:dev,
    portalName:res.portalName||portalName,
    addresses:startedHost?.addresses||[],
    clients:res.clients||[]
   })
  }catch(err){
   setError(err.message)
  }finally{
   setBusy(false)
  }
 }

 async function handleAddStaff(e){
  e.preventDefault()
  setUserMsg('')
  try{
   const clean=newUser.trim()
   if((books?.users||[]).some(u=>u.name.toLowerCase()===clean.toLowerCase())){
    setUserMsg('User already exists');return
   }
   const rec=await createUserRecord({name:clean,password:newPass,role:newRole})
   await save({...books,users:[...(books?.users||[]),rec]})
   setNewUser('');setNewPass('')
   setUserMsg(`Added user "${rec.name}" (${rec.role}). Synced across portal.`)
  }catch(err){
   setUserMsg(err.message)
  }
 }

 async function handleRemoveStaff(id){
  setUserMsg('')
  if((books?.users||[]).length<=1){setUserMsg('Cannot delete the last user.');return}
  try{
   await save({...books,users:books.users.filter(u=>u.id!==id)})
   setUserMsg('User removed.')
  }catch(err){
   setUserMsg(err.message)
  }
 }

 async function handleKickUser(userId){
  if(!hasDesktopLan||!window.desktop.lan.kickUser)return
  setUserMsg('')
  try{
   const res=await window.desktop.lan.kickUser(userId)
   if(res?.status)setHostInfo(res.status)
   setUserMsg('User session disconnected.')
  }catch(err){
   setUserMsg(err.message)
  }
 }

 return <div className="portal-panel">
  <div className="portal-grid">
   <section className="portal-card">
    <h3>{locked?'Portal Login & LAN Sync':'LAN Portal & User Login'}</h3>
    <div className="portal-modes" role="radiogroup" aria-label="Connection mode">
     <label className="inline-check"><input type="radio" name="mode" checked={mode==='host'} onChange={()=>{setMode('host');setRequireLogin(true);setError('');setStatus('')}}/> Host LAN Server (Main PC)</label>
     <label className="inline-check"><input type="radio" name="mode" checked={mode==='client'} onChange={()=>{setMode('client');setRequireLogin(true);setError('');setStatus('')}}/> Connect to LAN Server (Client PC)</label>
     <label className="inline-check"><input type="radio" name="mode" checked={mode==='local'} onChange={()=>{setMode('local');setError('');setStatus('')}}/> Standalone (This PC only)</label>
    </div>

    {mode==='host'&&<div className="portal-box">
     <div className="toolbar">
      <label>Portal Name<input value={portalName} onChange={e=>setPortalName(e.target.value)} placeholder="Office LAN Portal"/></label>
      <label>Port<input type="number" min="1024" max="65535" value={port} onChange={e=>setPort(e.target.value)} style={{width:90}}/></label>
      <button type="button" onClick={handleStartHostOnly} disabled={busy}>Start / Refresh Host</button>
      {hostInfo?.running&&<button type="button" onClick={handleStopHost} disabled={busy}>Stop Host</button>}
     </div>
     {hostInfo?.running&&<div className="portal-addresses">
      <b>Share one of these URLs with other computers on the same Wi-Fi / LAN:</b>
      {hostInfo.addresses.length?hostInfo.addresses.map(u=><div key={u} className="url-row"><code>{u}</code><button type="button" onClick={()=>navigator.clipboard?.writeText(u)}>Copy</button></div>):<p>No external LAN IPv4 found (use <code>{hostInfo.localUrl}</code> on this PC).</p>}
      <p>Connected computers: <b>{hostInfo.clients?.length||0}</b></p>
      <p><small>Only users created in Staff Users on this Host PC can connect. Each user can be connected on only one PC at a time.</small></p>
     </div>}
    </div>}

    {mode==='client'&&<div className="portal-box">
     <div className="toolbar">
      <label>Host Server URL<input value={serverUrl} onChange={e=>setServerUrl(e.target.value)} placeholder="http://192.168.1.50:47821" style={{minWidth:250}}/></label>
      <button type="button" onClick={handleTestClient} disabled={busy}>Test Connection</button>
     </div>
     {probeInfo&&<p className="portal-ok">Server ready: <b>{probeInfo.portalName}</b> ({probeInfo.hostName}) · Rev {probeInfo.revision} · {probeInfo.hasUsers?'Login required':'First-time Admin setup'}</p>}
    </div>}

    <form onSubmit={handleSubmit}>
     <div className="toolbar">
      <label>This Computer Name<input value={deviceName} onChange={e=>setDeviceName(e.target.value)} placeholder="Counter-1"/></label>
      <label>Username<input name="username" value={username} onChange={e=>setUsername(e.target.value)} autoFocus autoComplete="username" required={mode!=='local'||Boolean(books?.users?.length)}/></label>
      <label>Password<input name="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required={mode!=='local'||Boolean(books?.users?.length)}/></label>
      {needsAdminSetup&&<label>Confirm Password<input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" required/></label>}
     </div>
     {needsAdminSetup&&<p className="portal-hint">First-time setup: enter a username and password (min 4 characters) to create the Admin account for this portal.</p>}
     {mode==='local'&&<label className="inline-check"><input type="checkbox" checked={requireLogin} onChange={e=>setRequireLogin(e.target.checked)}/> Require login on startup</label>}
     <div className="toolbar">
      <button type="submit" disabled={busy}>{mode==='local'?'Confirm Login':'Login & Fetch Latest Data'}</button>
      {back&&<button type="button" onClick={back}>Back (Esc)</button>}
     </div>
     {status&&<p className="portal-ok" role="status">{status}</p>}
     {error&&<p className="error" role="alert">{error}</p>}
    </form>
   </section>

   <section className="portal-card">
    <h3>Auto-Backup on This Computer</h3>
    <p>Every login, save, and live LAN update automatically saves a backup copy on this computer.</p>
    {backupInfo?<div className="portal-box">
     <p>Saved backups: <b>{backupInfo.count}</b> rolling snapshots + <code>latest-backup.json</code></p>
     <p>Last saved: <b>{backupInfo.latestAt?new Date(backupInfo.latestAt).toLocaleString():'Not yet'}</b></p>
     <p>Folder: <code>{backupInfo.dir}</code></p>
     {hasDesktopLan&&<button type="button" onClick={()=>window.desktop.lan.openBackups()}>Open Auto-Backup Folder</button>}
    </div>:<p>Auto-backup folder is active in Desktop (Electron) mode.</p>}

    {!locked&&books&&<>
     <h3>Staff Users ({books.users?.length||0})</h3>
     <form onSubmit={handleAddStaff} className="toolbar">
      <label>Username<input value={newUser} onChange={e=>setNewUser(e.target.value)} required/></label>
      <label>Password<input type="password" value={newPass} onChange={e=>setNewPass(e.target.value)} required/></label>
      <label>Role<select value={newRole} onChange={e=>setNewRole(e.target.value)}><option value="staff">Staff</option><option value="admin">Admin</option></select></label>
      <button type="submit">Add User</button>
     </form>
     {userMsg&&<p role="status">{userMsg}</p>}
     {(books.users||[]).length>0&&<table><thead><tr><th>Username</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>{books.users.map(u=>{const active=(hostInfo?.sessions||[]).find(s=>s.userId===u.id||s.user?.toLowerCase()===u.name?.toLowerCase());return <tr key={u.id}><td>{u.name}</td><td>{u.role||'staff'}</td><td>{active?<span className="lock-badge">Connected: {active.device}</span>:'Offline'}</td><td>{active&&hasDesktopLan&&<button type="button" onClick={()=>handleKickUser(u.id)}>Disconnect</button>} <button type="button" onClick={()=>handleRemoveStaff(u.id)}>Remove</button></td></tr>})}</tbody></table>}
    </>}
   </section>
  </div>
 </div>
}

export function CompanySelect({books,save,back}){
 return <form onSubmit={async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await save({...books,settings:f});back()}catch(error){e.target.querySelector('[role="alert"]').textContent=error.message}}}><label>Company<select name="companyId" defaultValue={books.settings.companyId} autoFocus>{books.companies.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Financial year<select name="fy" defaultValue={books.settings.fy}>{Array.from({length:15},(_,i)=>2020+i).map(y=><option key={y}>{y}-{y+1}</option>)}</select></label><button>Confirm</button><p role="alert"/></form>
}
