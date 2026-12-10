import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createLanServer,getBackupInfo} from '../../electron/lanSync.mjs'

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

  // Second computer logs in & fetches latest
  const login2=await (await fetch(`${base}/api/login`,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({username:'owner',password:'secret123',deviceName:'Counter-2'})
  })).json()
  assert.equal(login2.books.revision,loginRes.books.revision)

  // Subscribe to SSE from Counter-2
  const ac=new AbortController()
  const sseRes=await fetch(`${base}/api/events?token=${encodeURIComponent(login2.token)}&device=Counter-2`,{signal:ac.signal})
  assert.equal(sseRes.status,200)
  const reader=sseRes.body.getReader()
  const decoder=new TextDecoder()
  let sseBuffer=''

  // Counter-1 saves a change
  const updatedState={...loginRes.books,notes:'Updated from Counter-1'}
  const pushRes=await (await fetch(`${base}/api/books`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${loginRes.token}`},
   body:JSON.stringify({state:updatedState,deviceName:'Counter-1'})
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
 }finally{
  await srv.stop()
  await rm(dir,{recursive:true,force:true})
 }
})
