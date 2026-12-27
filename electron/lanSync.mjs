import http from 'node:http'
import {mkdir,readdir,readFile,rename,rm,stat,writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {pbkdf2 as pbkdf2Cb,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const pbkdf2=promisify(pbkdf2Cb)
const MAX_BODY=25*1024*1024
const MAX_BACKUPS=20
const LOCK_TTL_MS=2*60*1000
const SESSION_HANDSHAKE_MS=15*1000

function isLoopbackAddress(addr){
 const s=String(addr||'').trim()
 return s==='127.0.0.1'||s==='::1'||s==='::ffff:127.0.0.1'
}

function isEmptyDb(data){
 if(!data||typeof data!=='object')return true
 return !(data.revision||0)&&!(data.users?.length)&&!(data.documents?.length)&&!(data.parties?.length)&&!(data.items?.length)
}

function hasRealData(data){
 if(!data||data.version!==1)return false
 return (data.users?.length||0)>0||(data.documents?.length||0)>0||(data.parties?.length||0)>0||(data.items?.length||0)>0
}

export async function portalDbExists(userDataDir){
 try{
  await stat(path.join(userDataDir,'lan-portal','portal-db.json'))
  return true
 }catch{
  return false
 }
}

function today(){
 const d=new Date()
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

function financialYear(date=today()){
 const [y,m]=date.split('-').map(Number)
 return m<4?`${y-1}-${y}`:`${y}-${y+1}`
}

export function defaultBooks(){
 return {
  version:1,
  revision:0,
  companies:[{id:'company-1',name:'SSB pharma',address:'Aligarh, Uttar Pradesh, India 202001',state:'27',gstin:''}],
  parties:[],
  items:[],
  groups:[{id:'debtors',name:'Sundry Debtors',kind:'Debtor'},{id:'creditors',name:'Sundry Creditors',kind:'Creditor'}],
  documents:[],
  users:[],
  notes:'',
  narrations:'',
  directory:[],
  settings:{companyId:'company-1',fy:financialYear()}
 }
}

export async function hashPasswordNode(password,salt){
 const derived=await pbkdf2(String(password),String(salt),100000,32,'sha256')
 return derived.toString('hex')
}

function safeEqualHex(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false
 try{
  const enc=new TextEncoder()
  return timingSafeEqual(enc.encode(a),enc.encode(b))
 }catch{
  return false
 }
}

async function atomicWriteJson(filePath,data){
 await mkdir(path.dirname(filePath),{recursive:true})
 const tmp=`${filePath}.${randomBytes(6).toString('hex')}.tmp`
 await writeFile(tmp,JSON.stringify(data,null,2),'utf8')
 await rename(tmp,filePath)
}

export async function saveAutoBackup(userDataDir,books){
 if(!userDataDir||!books)return null
 const dir=path.join(userDataDir,'auto-backups')
 await mkdir(dir,{recursive:true})
 const latestPath=path.join(dir,'latest-backup.json')
 let shouldWriteTimestamped=true
 try{
  const prev=JSON.parse(await readFile(latestPath,'utf8'))
  if((prev?.revision||0)===(books.revision||0)&&prev?.lastSync?.at===books?.lastSync?.at){
   shouldWriteTimestamped=false
  }
 }catch{
  // First backup on this machine
 }
 await atomicWriteJson(latestPath,books)
 const now=new Date()
 if(shouldWriteTimestamped){
  const stamp=now.toISOString().replace(/[:.]/g,'-')
  const rev=books.revision||0
  await atomicWriteJson(path.join(dir,`backup-rev${rev}-${stamp}.json`),books)
  const entries=(await readdir(dir)).filter(f=>f.startsWith('backup-')&&f.endsWith('.json')).sort()
  while(entries.length>MAX_BACKUPS){
   const oldest=entries.shift()
   await rm(path.join(dir,oldest),{force:true})
  }
 }
 return getBackupInfo(userDataDir)
}

export async function getBackupInfo(userDataDir){
 const dir=path.join(userDataDir,'auto-backups')
 try{
  const files=(await readdir(dir)).filter(f=>f.startsWith('backup-')&&f.endsWith('.json'))
  let latestAt=null
  try{
   const s=await stat(path.join(dir,'latest-backup.json'))
   latestAt=s.mtime.toISOString()
  }catch{
   latestAt=null
  }
  return {dir,count:files.length,latestAt}
 }catch{
  return {dir,count:0,latestAt:null}
 }
}

export function getLanAddresses(port){
 const nets=os.networkInterfaces(),urls=[]
 for(const list of Object.values(nets)){
  for(const info of list||[]){
   if(info.family==='IPv4'&&!info.internal){
    urls.push(`http://${info.address}:${port}`)
   }
  }
 }
 return urls
}

function readJsonBody(req){
 return new Promise((resolve,reject)=>{
  let size=0
  const chunks=[]
  req.on('data',chunk=>{
   size+=chunk.length
   if(size>MAX_BODY){reject(Error('Payload too large'));req.destroy();return}
   chunks.push(chunk)
  })
  req.on('end',()=>{
   try{
    const text=chunks.map(c=>c.toString('utf8')).join('')
    resolve(text?JSON.parse(text):{})
   }catch{
    reject(Error('Invalid JSON'))
   }
  })
  req.on('error',reject)
 })
}

function sendJson(res,status,payload){
 res.writeHead(status,{
  'Content-Type':'application/json; charset=utf-8',
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'Content-Type, Authorization',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
  'Cache-Control':'no-store'
 })
 res.end(JSON.stringify(payload))
}

export async function loadHostConfig(userDataDir){
 try{
  const raw=await readFile(path.join(userDataDir,'lan-portal','host-config.json'),'utf8')
  return JSON.parse(raw)
 }catch{
  return null
 }
}

export async function saveHostConfig(userDataDir,cfg){
 const filePath=path.join(userDataDir,'lan-portal','host-config.json')
 await atomicWriteJson(filePath,cfg)
 return cfg
}

export function createLanServer(userDataDir){
 const dbPath=path.join(userDataDir,'lan-portal','portal-db.json')
 let server=null
 let db=null
 let activePort=47821
 let portalName='Office LAN Portal'
 const sessions=new Map()
 const clients=new Map()
 const locks=new Map()
 let heartbeat=null

 async function loadOrInitDb(seedState){
  try{
   const raw=await readFile(dbPath,'utf8')
   const parsed=JSON.parse(raw)
   if(isEmptyDb(parsed)&&hasRealData(seedState)){
    db={...seedState}
    await atomicWriteJson(dbPath,db)
   }else{
    db=parsed
   }
  }catch{
   db=seedState&&seedState.version===1?{...seedState}:defaultBooks()
   await atomicWriteJson(dbPath,db)
  }
  return db
 }

 function broadcast(eventName,data){
  const line=`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
  for(const [id,client] of clients.entries()){
   try{
    client.res.write(line)
   }catch{
    clients.delete(id)
   }
  }
 }

 function getToken(req,urlObj,body){
  const auth=req.headers.authorization||''
  const bearer=auth.startsWith('Bearer ')?auth.slice(7).trim():''
  return bearer||urlObj.searchParams.get('token')||String(body?.token||'').trim()||''
 }

 function getSession(req,urlObj,body){
  const token=getToken(req,urlObj,body)
  if(!token)return null
  return sessions.get(token)||null
 }

 function isSessionOnline(s){
  if(!s)return false
  return Boolean(s.sseActive||(Date.now()-(s.lastSeenAt||0)<SESSION_HANDSHAKE_MS))
 }

 function sameSessionClient(s,clientId,deviceName){
  if(!s)return false
  if(clientId&&s.clientId)return s.clientId===clientId
  return Boolean(deviceName&&s.deviceName===deviceName)
 }

 function findOtherActiveUserSession(userId,clientId,deviceName){
  for(const s of sessions.values()){
   if(s.userId!==userId)continue
   if(!isSessionOnline(s))continue
   if(sameSessionClient(s,clientId,deviceName))continue
   return s
  }
  return null
 }

 function activeSessionsList(){
  const out=[]
  for(const s of sessions.values()){
   if(!isSessionOnline(s))continue
   out.push({
    userId:s.userId,
    user:s.username,
    role:s.role,
    device:s.deviceName,
    ip:s.ip||'',
    clientId:s.clientId||'',
    connectedAt:s.connectedAt,
    sseActive:Boolean(s.sseActive)
   })
  }
  return out
 }

 function dropSessionByToken(token){
  const s=sessions.get(token)
  if(!s)return false
  sessions.delete(token)
  let locksChanged=false
  if(s.clientId){
   locksChanged=releaseClientLocks(s.clientId)
   const client=clients.get(s.clientId)
   if(client){
    clients.delete(s.clientId)
    try{client.res.end()}catch{/* ignore */}
   }
  }
  broadcast('clients-updated',{clients:connectedList()})
  if(locksChanged)broadcast('locks-updated',{locks:activeLocks()})
  return true
 }

 function kickUserSessions(userId){
  const tokens=[]
  for(const [tok,s] of sessions.entries()){
   if(s.userId===userId)tokens.push(tok)
  }
  let kicked=0
  for(const tok of tokens){
   if(dropSessionByToken(tok))kicked++
  }
  return kicked
 }

 function connectedList(){
  return Array.from(clients.values()).map(c=>({
   id:c.id,
   user:c.user,
   device:c.device,
   ip:c.ip,
   connectedAt:c.connectedAt
  }))
 }

 function pruneExpiredLocks(){
  const now=Date.now()
  let changed=false
  for(const [docId,lock] of locks.entries()){
   if(!lock||lock.expiresAt<=now){
    locks.delete(docId)
    changed=true
   }
  }
  return changed
 }

 function activeLocks(){
  pruneExpiredLocks()
  return Array.from(locks.values())
 }

 function isSameLockOwner(lock,session,clientId,device){
  if(!lock)return false
  if(clientId&&lock.clientId)return lock.clientId===clientId
  if(session?.userId&&lock.userId)return lock.userId===session.userId&&lock.device===device
  return lock.user===(session?.username||'Local')&&lock.device===device
 }

 function releaseClientLocks(clientId){
  if(!clientId)return false
  let changed=false
  for(const [docId,lock] of locks.entries()){
   if(lock.clientId===clientId){
    locks.delete(docId)
    changed=true
   }
  }
  return changed
 }

 function findLockedConflict(existingDocs,incomingDocs,session,clientId,device){
  pruneExpiredLocks()
  if(!locks.size)return null
  const prevById=new Map((existingDocs||[]).map(d=>[d.id,d]))
  const nextById=new Map((incomingDocs||[]).map(d=>[d.id,d]))
  for(const [docId,lock] of locks.entries()){
   if(isSameLockOwner(lock,session,clientId,device))continue
   const prev=prevById.get(docId)
   const next=nextById.get(docId)
   if(!prev&&!next)continue
   if(!prev||!next||JSON.stringify(prev)!==JSON.stringify(next)){
    return lock
   }
  }
  return null
 }

 async function handleRequest(req,res){
  if(req.method==='OPTIONS'){
   res.writeHead(204,{
    'Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Headers':'Content-Type, Authorization',
    'Access-Control-Allow-Methods':'GET, POST, OPTIONS'
   })
   res.end()
   return
  }
  const urlObj=new URL(req.url||'/','http://127.0.0.1')
  const pathname=urlObj.pathname
  try{
   if(req.method==='GET'&&pathname==='/api/health'){
    return sendJson(res,200,{
     ok:true,
     portalName,
     version:1,
     revision:db?.revision||0,
     hasUsers:(db?.users?.length||0)>0,
     userCount:db?.users?.length||0,
     hostName:os.hostname(),
     addresses:getLanAddresses(activePort),
     clients:connectedList()
    })
   }

   if(req.method==='POST'&&pathname==='/api/login'){
    const body=await readJsonBody(req)
    const username=String(body.username||'').trim()
    const password=String(body.password||'')
    const deviceName=String(body.deviceName||'Workstation').trim()||'Workstation'
    const clientId=String(body.clientId||'').trim()
    const remoteIp=req.socket?.remoteAddress||''
    const users=db.users||[]
    let matched=null

    if(!users.length){
     if(!isLoopbackAddress(remoteIp)){
      return sendJson(res,403,{error:'Only users created on the Host PC can connect. Create users on the main computer first.'})
     }
     if(!username||password.length<4){
      return sendJson(res,400,{error:'Create an admin account: username and password (min 4 chars) required.'})
     }
     const salt=randomBytes(16).toString('hex')
     const hash=await hashPasswordNode(password,salt)
     matched={id:randomUUID(),name:username,role:'admin',salt,hash,createdAt:new Date().toISOString()}
     db={...db,users:[matched],revision:(db.revision||0)+1,lastSync:{by:username,device:deviceName,at:new Date().toISOString()}}
     await atomicWriteJson(dbPath,db)
     await saveAutoBackup(userDataDir,db)
     broadcast('books-updated',{books:db,by:username,device:deviceName,at:db.lastSync.at})
    }else{
     const found=users.find(u=>u.name.toLowerCase()===username.toLowerCase())
     if(!found)return sendJson(res,401,{error:'Only users created on the Host PC can connect. Invalid username or password.'})
     const hash=await hashPasswordNode(password,found.salt)
     if(!safeEqualHex(hash,found.hash))return sendJson(res,401,{error:'Invalid username or password'})
     matched=found
    }

    const other=findOtherActiveUserSession(matched.id,clientId,deviceName)
    if(other){
     return sendJson(res,409,{
      error:`User "${matched.name}" is already connected on ${other.deviceName}. Disconnect that PC before connecting here.`,
      activeSession:{user:other.username,device:other.deviceName}
     })
    }

    // Replace any previous session held by this same client/device
    for(const [oldTok,oldSess] of sessions.entries()){
     if(sameSessionClient(oldSess,clientId,deviceName)){
      sessions.delete(oldTok)
     }
    }

    const token=randomBytes(24).toString('hex')
    sessions.set(token,{
     token,
     userId:matched.id,
     username:matched.name,
     role:matched.role||'staff',
     deviceName,
     clientId,
     ip:remoteIp,
     connectedAt:new Date().toISOString(),
     lastSeenAt:Date.now(),
     sseActive:false
    })
    return sendJson(res,200,{
     ok:true,
     token,
     portalName,
     user:{id:matched.id,name:matched.name,role:matched.role||'admin'},
     books:db,
     clients:connectedList(),
     locks:activeLocks()
    })
   }

   if(req.method==='POST'&&pathname==='/api/logout'){
    const body=await readJsonBody(req).catch(()=>({}))
    const token=getToken(req,urlObj,body)
    if(token)dropSessionByToken(token)
    return sendJson(res,200,{ok:true})
   }

   const session=getSession(req,urlObj)
   if((db?.users?.length||0)>0&&!session){
    return sendJson(res,401,{error:'Authentication required. Please log in.'})
   }

   if(req.method==='GET'&&pathname==='/api/sessions'){
    return sendJson(res,200,{ok:true,sessions:activeSessionsList()})
   }

   if(req.method==='POST'&&pathname==='/api/sessions/kick'){
    if(!isLoopbackAddress(req.socket?.remoteAddress)&&session?.role!=='admin'){
     return sendJson(res,403,{error:'Only admin on Host PC can disconnect users.'})
    }
    const body=await readJsonBody(req)
    const userId=String(body?.userId||'').trim()
    const kicked=userId?kickUserSessions(userId):0
    return sendJson(res,200,{ok:true,kicked,sessions:activeSessionsList()})
   }

   if(req.method==='GET'&&pathname==='/api/books'){
    return sendJson(res,200,{ok:true,books:db,portalName,clients:connectedList(),locks:activeLocks()})
   }

   if(req.method==='GET'&&pathname==='/api/locks'){
    return sendJson(res,200,{ok:true,locks:activeLocks()})
   }

   if(req.method==='POST'&&pathname==='/api/locks/acquire'){
    const body=await readJsonBody(req)
    const docId=String(body?.docId||'').trim()
    if(!docId)return sendJson(res,400,{error:'Document ID is required'})
    const docNumber=String(body?.docNumber||'').trim()
    const clientId=String(body?.clientId||'').trim()
    const device=String(body?.deviceName||session?.deviceName||'Workstation').trim()||'Workstation'
    const user=session?.username||String(body?.user||'Local')
    const userId=session?.userId||''
    pruneExpiredLocks()
    const existing=locks.get(docId)
    if(existing&&!isSameLockOwner(existing,session,clientId,device)){
     return sendJson(res,423,{
      error:`This bill is currently being updated by ${existing.user} (${existing.device}).`,
      lock:existing,
      locks:activeLocks()
     })
    }
    const now=Date.now()
    const lock={
     docId,
     docNumber:docNumber||existing?.docNumber||'',
     user,
     userId,
     device,
     clientId,
     lockedAt:existing?.lockedAt||new Date(now).toISOString(),
     expiresAt:now+LOCK_TTL_MS
    }
    locks.set(docId,lock)
    const all=activeLocks()
    broadcast('locks-updated',{locks:all})
    return sendJson(res,200,{ok:true,lock,locks:all})
   }

   if(req.method==='POST'&&pathname==='/api/locks/release'){
    const body=await readJsonBody(req)
    const docId=String(body?.docId||'').trim()
    const clientId=String(body?.clientId||'').trim()
    const device=String(body?.deviceName||session?.deviceName||'Workstation').trim()||'Workstation'
    pruneExpiredLocks()
    const existing=locks.get(docId)
    if(existing&&isSameLockOwner(existing,session,clientId,device)){
     locks.delete(docId)
     const all=activeLocks()
     broadcast('locks-updated',{locks:all})
     return sendJson(res,200,{ok:true,locks:all})
    }
    return sendJson(res,200,{ok:true,locks:activeLocks()})
   }

   if(req.method==='POST'&&pathname==='/api/books'){
    const body=await readJsonBody(req)
    const incoming=body?.state
    if(!incoming||incoming.version!==1)return sendJson(res,400,{error:'Invalid books payload'})
    const clientId=String(body?.clientId||'').trim()
    const actor=session?.username||body?.user||'Local'
    const device=String(body?.deviceName||session?.deviceName||'Workstation')
    const lockConflict=findLockedConflict(db.documents,incoming.documents,session,clientId,device)
    if(lockConflict){
     return sendJson(res,423,{
      error:`Bill ${lockConflict.docNumber||lockConflict.docId} is currently being updated by ${lockConflict.user} (${lockConflict.device}).`,
      lock:lockConflict,
      locks:activeLocks()
     })
    }
    const expectedRev=db.revision||0
    const gotRev=incoming.revision||0
    if(expectedRev!==gotRev){
     return sendJson(res,409,{
      error:'Another computer saved newer changes. Latest data has been fetched.',
      books:db
     })
    }
    const at=new Date().toISOString()
    const next={
     ...incoming,
     revision:expectedRev+1,
     lastSync:{by:actor,device,at}
    }
    db=next
    await atomicWriteJson(dbPath,db)
    await saveAutoBackup(userDataDir,db)
    broadcast('books-updated',{books:db,by:actor,device,at})
    return sendJson(res,200,{ok:true,books:db})
   }

   if(req.method==='GET'&&pathname==='/api/events'){
    const clientId=urlObj.searchParams.get('clientId')||randomUUID()
    const device=urlObj.searchParams.get('device')||session?.deviceName||'Workstation'
    const user=session?.username||'Guest'
    const ip=req.socket?.remoteAddress||''
    if(session){
     session.clientId=clientId
     session.sseActive=true
     session.lastSeenAt=Date.now()
    }
    res.writeHead(200,{
     'Content-Type':'text/event-stream',
     'Cache-Control':'no-cache',
     Connection:'keep-alive',
     'Access-Control-Allow-Origin':'*'
    })
    res.write(`event: connected\ndata: ${JSON.stringify({clientId,revision:db?.revision||0,portalName,locks:activeLocks()})}\n\n`)
    clients.set(clientId,{id:clientId,res,user,device,ip,connectedAt:new Date().toISOString()})
    broadcast('clients-updated',{clients:connectedList()})
    req.on('close',()=>{
     clients.delete(clientId)
     if(session&&session.clientId===clientId){
      session.sseActive=false
      session.lastSeenAt=0
     }
     broadcast('clients-updated',{clients:connectedList()})
     if(releaseClientLocks(clientId)){
      broadcast('locks-updated',{locks:activeLocks()})
     }
    })
    return
   }

   return sendJson(res,404,{error:'Not found'})
  }catch(e){
   return sendJson(res,500,{error:e?.message||'Server error'})
  }
 }

 async function start({port=47821,name='Office LAN Portal',seedState=null,persist=true}={}){
  if(server)await stop({disableAutoStart:false})
  activePort=Number(port)||47821
  portalName=String(name||'Office LAN Portal').trim()||'Office LAN Portal'
  await loadOrInitDb(seedState)
  await saveAutoBackup(userDataDir,db)
  server=http.createServer((req,res)=>{void handleRequest(req,res)})
  await new Promise((resolve,reject)=>{
   server.once('error',reject)
   server.listen(activePort,'0.0.0.0',()=>{
    server.off('error',reject)
    resolve()
   })
  })
  if(persist){
   await saveHostConfig(userDataDir,{autoStart:true,port:activePort,portalName})
  }
  heartbeat=setInterval(()=>{
   if(pruneExpiredLocks()){
    broadcast('locks-updated',{locks:activeLocks()})
   }
   for(const [id,client] of clients.entries()){
    try{client.res.write(': ping\n\n')}catch{clients.delete(id)}
   }
  },20000)
  return status()
 }

 async function stop({disableAutoStart=false}={}){
  if(heartbeat){clearInterval(heartbeat);heartbeat=null}
  for(const client of clients.values()){
   try{client.res.end()}catch{
    // ignore
   }
  }
  clients.clear()
  sessions.clear()
  locks.clear()
  if(server){
   const s=server
   server=null
   await new Promise(resolve=>s.close(()=>resolve()))
  }
  if(disableAutoStart){
   await saveHostConfig(userDataDir,{autoStart:false,port:activePort,portalName})
  }
  return status()
 }

 function status(){
  return {
   running:Boolean(server),
   port:activePort,
   portalName,
   addresses:server?getLanAddresses(activePort):[],
   localUrl:server?`http://127.0.0.1:${activePort}`:'',
   clients:connectedList(),
   sessions:activeSessionsList(),
   locks:activeLocks(),
   revision:db?.revision||0,
   hasUsers:(db?.users?.length||0)>0
  }
 }

 return {start,stop,status,kickUser:kickUserSessions,getDbPath:()=>dbPath}
}
