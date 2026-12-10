const DB='marg-pharma-v1'
export const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
export const financialYear=(date=today())=>{const [y,m]=date.split('-').map(Number);return m<4?`${y-1}-${y}`:`${y}-${y+1}`}
export const initial=()=>({version:1,companies:[{id:'company-1',name:'SSB pharma',address:'Aligarh, Uttar Pradesh, India 202001',state:'27',gstin:''}],parties:[],items:[],groups:[{id:'debtors',name:'Sundry Debtors',kind:'Debtor'},{id:'creditors',name:'Sundry Creditors',kind:'Creditor'}],documents:[],users:[],notes:'',narrations:'',directory:[],settings:{companyId:'company-1',fy:financialYear()}})
function connect(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('books');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function readBooks(){const db=await connect();return new Promise((resolve,reject)=>{const t=db.transaction('books');const r=t.objectStore('books').get('state');r.onsuccess=()=>resolve(r.result||initial());r.onerror=()=>reject(r.error);t.oncomplete=()=>db.close()})}
export async function writeBooks(state){const db=await connect();return new Promise((resolve,reject)=>{
 const t=db.transaction('books','readwrite'),store=t.objectStore('books'),get=store.get('state');let next,failure
 get.onsuccess=()=>{if((get.result?.revision||0)!==(state.revision||0)){failure=Error('Books changed in another window. Reload before saving.');t.abort();return}next={...state,revision:(state.revision||0)+1};store.put(next,'state')}
 t.oncomplete=()=>{db.close();resolve(next)};t.onerror=()=>{db.close();reject(t.error)};t.onabort=()=>{db.close();reject(failure||t.error||Error('Save aborted'))}
})}
export async function mirrorBooks(state){const db=await connect();return new Promise((resolve,reject)=>{
 const t=db.transaction('books','readwrite');t.objectStore('books').put(state,'state')
 t.oncomplete=()=>{db.close();resolve(state)};t.onerror=()=>{db.close();reject(t.error)}
})}
export async function hashPassword(password,salt){const bytes=new TextEncoder();const key=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits']);return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes.encode(salt),iterations:100000,hash:'SHA-256'},key,256)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function createUserRecord({name,password,role='staff'}){
 const clean=String(name||'').trim()
 if(!clean)throw Error('Username is required')
 if(!password||String(password).length<4)throw Error('Password must be at least 4 characters')
 const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
 const hash=await hashPassword(String(password),salt)
 return {id:crypto.randomUUID(),name:clean,role,salt,hash,createdAt:new Date().toISOString()}
}
export async function verifyUserPassword(user,password){
 if(!user?.salt||!user?.hash)return false
 const computed=await hashPassword(String(password||''),user.salt)
 return computed===user.hash
}
