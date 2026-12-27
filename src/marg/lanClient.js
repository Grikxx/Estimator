const PORTAL_KEY='marg-portal-config-v1'

export const defaultPortalConfig=()=>({
 mode:(typeof window!=='undefined'&&window.desktop?.lan)?'host':'local', // 'local' | 'host' | 'client'
 explicitLocal:false,
 serverUrl:'',
 port:47821,
 portalName:'Office LAN Portal',
 requireLogin:false,
 lastUser:'',
 deviceName:''
})

export function loadPortalConfig(){
 try{
  const raw=localStorage.getItem(PORTAL_KEY)
  const base=defaultPortalConfig()
  if(!raw)return base
  const parsed=JSON.parse(raw)
  const merged={...base,...parsed}
  if(typeof window!=='undefined'&&window.desktop?.lan&&merged.mode==='local'&&!merged.explicitLocal){
   merged.mode='host'
  }
  return merged
 }catch{
  return defaultPortalConfig()
 }
}

export function savePortalConfig(cfg){
 const next={...defaultPortalConfig(),...cfg}
 localStorage.setItem(PORTAL_KEY,JSON.stringify(next))
 return next
}

export function normalizeServerUrl(input){
 let s=String(input||'').trim()
 if(!s)return ''
 if(!/^https?:\/\//i.test(s))s='http://'+s
 return s.replace(/\/+$/,'')
}

async function parseResponse(res){
 const data=await res.json().catch(()=>({}))
 if(!res.ok){
  const err=Error(data?.error||`HTTP ${res.status}`)
  err.status=res.status
  err.data=data
  throw err
 }
 return data
}

export async function probeServer(url){
 const base=normalizeServerUrl(url)
 if(!base)throw Error('Enter a valid server address, e.g. http://192.168.1.50:47821')
 const res=await fetch(`${base}/api/health`,{cache:'no-store'})
 return parseResponse(res)
}

export async function loginToPortal({url,username,password,deviceName,clientId=''}){
 const base=normalizeServerUrl(url)
 const res=await fetch(`${base}/api/login`,{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({username,password,deviceName,clientId})
 })
 return parseResponse(res)
}

export async function logoutFromPortal(url,token){
 const base=normalizeServerUrl(url)
 if(!base||!token)return
 try{
  await fetch(`${base}/api/logout`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
   body:JSON.stringify({token})
  })
 }catch{/* ignore */}
}

export async function fetchPortalBooks(url,token){
 const base=normalizeServerUrl(url)
 const headers=token?{Authorization:`Bearer ${token}`}:{}
 const res=await fetch(`${base}/api/books`,{headers,cache:'no-store'})
 return parseResponse(res)
}

export async function pushPortalBooks(url,token,state,deviceName,clientId=''){
 const base=normalizeServerUrl(url)
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization=`Bearer ${token}`
 const res=await fetch(`${base}/api/books`,{
  method:'POST',
  headers,
  body:JSON.stringify({state,deviceName,clientId})
 })
 return parseResponse(res)
}

export async function acquirePortalLock(url,token,{docId,docNumber='',deviceName='',clientId=''}){
 const base=normalizeServerUrl(url)
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization=`Bearer ${token}`
 const res=await fetch(`${base}/api/locks/acquire`,{
  method:'POST',
  headers,
  body:JSON.stringify({docId,docNumber,deviceName,clientId})
 })
 return parseResponse(res)
}

export async function releasePortalLock(url,token,{docId,deviceName='',clientId=''}){
 const base=normalizeServerUrl(url)
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization=`Bearer ${token}`
 const res=await fetch(`${base}/api/locks/release`,{
  method:'POST',
  headers,
  body:JSON.stringify({docId,deviceName,clientId})
 })
 return parseResponse(res)
}

export function subscribePortalEvents(url,token,deviceName,clientId,{onUpdate,onClients,onLocks,onStatus}){
 const base=normalizeServerUrl(url)
 const params=new URLSearchParams()
 if(token)params.set('token',token)
 if(deviceName)params.set('device',deviceName)
 if(clientId)params.set('clientId',clientId)
 const es=new EventSource(`${base}/api/events?${params.toString()}`)
 onStatus?.('connecting')
 es.addEventListener('connected',e=>{
  onStatus?.('live')
  try{
   const payload=JSON.parse(e.data)
   if(Array.isArray(payload.locks))onLocks?.(payload.locks)
  }catch{
   // ignore malformed event
  }
 })
 es.addEventListener('books-updated',e=>{
  try{
   const payload=JSON.parse(e.data)
   onUpdate?.(payload)
  }catch{
   // ignore malformed event
  }
 })
 es.addEventListener('clients-updated',e=>{
  try{
   const payload=JSON.parse(e.data)
   onClients?.(payload.clients||[])
  }catch{
   // ignore
  }
 })
 es.addEventListener('locks-updated',e=>{
  try{
   const payload=JSON.parse(e.data)
   onLocks?.(payload.locks||[])
  }catch{
   // ignore
  }
 })
 es.onerror=()=>{
  onStatus?.('reconnecting')
 }
 return ()=>es.close()
}

export async function saveLocalAutoBackup(books){
 if(!books)return null
 if(window.desktop?.lan?.saveAutoBackup){
  try{
   return await window.desktop.lan.saveAutoBackup(books)
  }catch{
   return null
  }
 }
 return null
}
