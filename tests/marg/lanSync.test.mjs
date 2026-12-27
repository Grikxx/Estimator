import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createLanServer,getBackupInfo,loadHostConfig,portalDbExists} from '../../electron/lanSync.mjs'

test('LAN portal server: auth, real-time SSE broadcast, conflict detection, and auto-backup',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'marg-lan-test-'))
 const srv=createLanServer(dir)
 try{
  const testPort=47900+Math.floor(Math.random()*500)
  const info=await srv.start({port:testPort,name:'Test Office Portal'})
  assert.equal(info.running,true)
  const base=info.localUrl

  const health=await (await fetch(`${base}/api/health`)).json()
  assert.equal(health.ok,true)
  assert.equal(health.portalName,'Test Office Portal')
  assert.equal(health.hasUsers,false)

  // First login creates admin
  const loginRes=await (await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'owner',password:'secret123',deviceName:'Counter-1'})
  })).json()
  assert.equal(loginRes.ok,true)
  assert.equal(loginRes.user.name,'owner')
  assert.ok(loginRes.token)

  // Wrong password rejected
  const badLogin=await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'owner',password:'wrongpass',deviceName:'Counter-2'})
  })
  assert.equal(badLogin.status,401)

  // Second computer logs in with the SAME user while Counter-1 has NOT opened SSE yet (within handshake window) -> 409
  const dupBeforeSse=await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'owner',password:'secret123',deviceName:'Counter-2',clientId:'c2-dup'})
  })
  assert.equal(dupBeforeSse.status,409)

  // Counter-1 logs out -> frees slot so Counter-2 can log in
  const logout1=await fetch(`${base}/api/logout`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({token:loginRes.token})
  })
  assert.equal(logout1.status,200)

  // Add a second staff user so Counter-1 and Counter-2 can connect simultaneously for SSE & lock tests
  const loginAdmin=await (await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'owner',password:'secret123',deviceName:'Counter-1',clientId:'c1'})
  })).json()
  assert.equal(loginAdmin.ok,true)
  const staffSalt='0102030405060708090a0b0c0d0e0f10'
  const {hashPasswordNode}=await import('../../electron/lanSync.mjs')
  const staffHash=await hashPasswordNode('staffpass',staffSalt)
  const withStaff={...loginAdmin.books,users:[...loginAdmin.books.users,{id:'staff-1',name:'staff',role:'staff',salt:staffSalt,hash:staffHash}]}
  const staffSave=await (await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginAdmin.token}`},
   body:JSON.stringify({state:withStaff,deviceName:'Counter-1',clientId:'c1'})
  })).json()
  assert.equal(staffSave.ok,true)

  // Unknown user (not created on Host PC) cannot connect
  const unknownLogin=await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'stranger',password:'secret123',deviceName:'Counter-9',clientId:'c9'})
  })
  assert.equal(unknownLogin.status,401)

  // Second computer logs in as 'staff' & fetches latest
  const login2=await (await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'staff',password:'staffpass',deviceName:'Counter-2',clientId:'c2-sse'})
  })).json()
  assert.equal(login2.ok,true)
  assert.equal(login2.books.revision,staffSave.books.revision)

  // Replace loginRes reference for downstream assertions
  Object.assign(loginRes,loginAdmin,{books:staffSave.books})

  // Subscribe to SSE from Counter-2
  const ac=new AbortController()
  const sseRes=await fetch(`${base}/api/events?token=${encodeURIComponent(login2.token)}&device=Counter-2&clientId=c2-sse`,{signal:ac.signal})
  assert.equal(sseRes.status,200)
  const reader=sseRes.body.getReader()
  const decoder=new TextDecoder()
  let sseBuffer=''

  // While Counter-2 is connected via SSE, a 3rd PC cannot connect as 'staff'
  const dupStaff=await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'staff',password:'staffpass',deviceName:'Counter-3',clientId:'c3'})
  })
  assert.equal(dupStaff.status,409)

  // Counter-1 saves a change
  const updatedState={...loginRes.books,notes:'Updated from Counter-1'}
  const pushRes=await (await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({state:updatedState,deviceName:'Counter-1',clientId:'c1'})
  })).json()
  assert.equal(pushRes.ok,true)
  assert.equal(pushRes.books.revision,loginRes.books.revision+1)
  assert.equal(pushRes.books.lastSync.device,'Counter-1')

  // Verify Counter-2 receives books-updated over SSE
  while(!sseBuffer.includes('event: books-updated')){
   const {value,done}=await reader.read()
   if(done)break
   sseBuffer+=decoder.decode(value,{stream:true})
  }
  ac.abort()
  assert.ok(sseBuffer.includes('Updated from Counter-1'))

  // Stale revision returns 409 Conflict
  const conflictRes=await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${login2.token}`},
   body:JSON.stringify({state:loginRes.books,deviceName:'Counter-2'})
  })
  assert.equal(conflictRes.status,409)

  // Verify auto-backups written to disk
  const bInfo=await getBackupInfo(dir)
  assert.ok(bInfo.count>=2)
  const files=await readdir(bInfo.dir)
  assert.ok(files.includes('latest-backup.json'))

  // Verify host config persisted for automatic startup on main PC
  const hostCfg=await loadHostConfig(dir)
  assert.equal(hostCfg.autoStart,true)
  assert.equal(hostCfg.port,testPort)
  assert.equal(hostCfg.portalName,'Test Office Portal')

  // Document edit locking between Counter-1 and Counter-2
  const acLocks=new AbortController()
  const lockSse=await fetch(`${base}/api/events?token=${encodeURIComponent(login2.token)}&device=Counter-2&clientId=c2-sse`,{signal:acLocks.signal})
  const lockReader=lockSse.body.getReader()
  let lockBuf=''

  // Seed a document first
  const doc1={id:'doc-1',number:'EST/2026-2027/0001',type:'Quotations/Estimates',total:1000}
  const doc2={id:'doc-2',number:'EST/2026-2027/0002',type:'Quotations/Estimates',total:2000}
  const seedRes=await (await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({state:{...pushRes.books,documents:[doc1,doc2]},deviceName:'Counter-1',clientId:'c1'})
  })).json()
  assert.equal(seedRes.ok,true)

  // Counter-1 acquires lock on doc-1
  const acq1=await fetch(`${base}/api/locks/acquire`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({docId:'doc-1',docNumber:'EST/2026-2027/0001',deviceName:'Counter-1',clientId:'c1'})
  })
  assert.equal(acq1.status,200)

  // Counter-2 receives locks-updated SSE event
  while(!lockBuf.includes('event: locks-updated')){
   const {value,done}=await lockReader.read()
   if(done)break
   lockBuf+=decoder.decode(value,{stream:true})
  }
  assert.ok(lockBuf.includes('EST/2026-2027/0001'))

  // Counter-2 blocked from acquiring lock on doc-1 (423 Locked)
  const acq2=await fetch(`${base}/api/locks/acquire`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${login2.token}`},
   body:JSON.stringify({docId:'doc-1',docNumber:'EST/2026-2027/0001',deviceName:'Counter-2',clientId:'c2-sse'})
  })
  assert.equal(acq2.status,423)

  // Counter-2 blocked from overwriting doc-1 (423 Locked)
  const badSave=await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${login2.token}`},
   body:JSON.stringify({state:{...seedRes.books,documents:[{...doc1,total:9999},doc2]},deviceName:'Counter-2',clientId:'c2-sse'})
  })
  assert.equal(badSave.status,423)

  // Counter-2 CAN still edit unlocked doc-2
  const okSave=await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${login2.token}`},
   body:JSON.stringify({state:{...seedRes.books,documents:[doc1,{...doc2,total:2500}]},deviceName:'Counter-2',clientId:'c2-sse'})
  })
  assert.equal(okSave.status,200)

  // Counter-1 releases lock -> Counter-2 can now acquire it
  const rel1=await fetch(`${base}/api/locks/release`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({docId:'doc-1',deviceName:'Counter-1',clientId:'c1'})
  })
  assert.equal(rel1.status,200)
  const acq2b=await fetch(`${base}/api/locks/acquire`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${login2.token}`},
   body:JSON.stringify({docId:'doc-1',docNumber:'EST/2026-2027/0001',deviceName:'Counter-2',clientId:'c2-sse'})
  })
  assert.equal(acq2b.status,200)

  // SSE disconnect auto-releases Counter-2's lock
  acLocks.abort()
  await new Promise(r=>setTimeout(r,80))
  const locksAfterDrop=await (await fetch(`${base}/api/locks`,{headers:{Authorization:`Bearer ${loginRes.token}`}})).json()
  assert.equal(locksAfterDrop.locks.length,0)

  // Host kickUser frees connected session immediately
  const ac2=new AbortController()
  await fetch(`${base}/api/events?token=${encodeURIComponent(login2.token)}&device=Counter-2&clientId=c2-sse`,{signal:ac2.signal})
  await new Promise(r=>setTimeout(r,50))
  assert.equal(srv.kickUser('staff-1'),1)
  ac2.abort()
  const reloginStaff=await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'staff',password:'staffpass',deviceName:'Counter-3',clientId:'c3'})
  })
  assert.equal(reloginStaff.status,200)

  // portalDbExists reports true
  assert.equal(await portalDbExists(dir),true)

  // Stopping with disableAutoStart persists autoStart: false
  await srv.stop({disableAutoStart:true})
  const hostCfgAfter=await loadHostConfig(dir)
  assert.equal(hostCfgAfter.autoStart,false)
 }finally{
  await srv.stop()
  await rm(dir,{recursive:true,force:true})
 }
})
