import {replay} from './engine.js'
import {balances} from './reports.js'
import {financialYear,today} from './store.js'

export function prevFy(fy){
 const [y1,y2]=String(fy||financialYear()).split('-').map(Number)
 return `${y1-1}-${y2-1}`
}

export function nextFy(fy){
 const [y1,y2]=String(fy||financialYear()).split('-').map(Number)
 return `${y1+1}-${y2+1}`
}

export function fyRange(fy){
 const [y1,y2]=String(fy||financialYear()).split('-').map(Number)
 return {from:`${y1}-04-01`,to:`${y2}-03-31`}
}

export function computeClosingSnapshot(books,companyId,fy){
 const {from,to}=fyRange(fy)
 const closing=balances(books,companyId,to)
 const stock=replay({...books,documents:books.documents.filter(d=>d.date<=to)}).stock[companyId]||{}
 const partyBalances={}
 for(const p of books.parties.filter(x=>x.companyId===companyId)){
  partyBalances[p.id]=closing[p.id]||0
 }
 const itemStock={}
 for(const i of books.items.filter(x=>x.companyId===companyId)){
  const s=stock[i.id]||{qty:0,value:0}
  itemStock[i.id]={qty:s.qty||0,value:s.value||0}
 }
 const fyDocs=books.documents.filter(d=>d.companyId===companyId&&d.date>=from&&d.date<=to)
 const cashBalance=closing.cash||0
 const bankBalance=closing.bank||0
 const sigParts=[
  fy,
  fyDocs.length,
  cashBalance,
  bankBalance,
  ...Object.keys(partyBalances).sort().map(id=>`${id}:${partyBalances[id]}`),
  ...Object.keys(itemStock).sort().map(id=>`${id}:${itemStock[id].qty}:${itemStock[id].value}`),
  ...fyDocs.map(d=>`${d.id}:${d.date}:${d.total||0}:${d.status||''}`).sort()
 ]
 return {
  fy,
  asOf:to,
  docCount:fyDocs.length,
  cashBalance,
  bankBalance,
  partyBalances,
  itemStock,
  signature:sigParts.join('|')
 }
}

export function carryForwardFy(books,fromFy,toFy,{switchTo=true}={}){
 const companyId=books.settings.companyId
 const snap=computeClosingSnapshot(books,companyId,fromFy)
 const prevMeta=books.fyMeta||{}
 const compMeta=prevMeta[companyId]||{}
 const nowIso=new Date().toISOString()
 const nextMeta={
  ...prevMeta,
  [companyId]:{
   ...compMeta,
   [fromFy]:{
    ...(compMeta[fromFy]||{}),
    lastCarriedTo:toFy,
    lastCarriedAt:nowIso
   },
   [toFy]:{
    ...(compMeta[toFy]||{}),
    carriedFrom:fromFy,
    carriedAt:nowIso,
    sourceSignature:snap.signature,
    openingSnapshot:snap
   }
  }
 }
 return {
  ...books,
  fyMeta:nextMeta,
  settings:switchTo?{...books.settings,fy:toFy}:books.settings
 }
}

export function hasPendingCarryForward(books,companyId,fy){
 const meta=books.fyMeta?.[companyId]?.[fy]
 if(!meta?.carriedFrom)return null
 const fromFy=meta.carriedFrom
 const current=computeClosingSnapshot(books,companyId,fromFy)
 if(current.signature===meta.sourceSignature)return null
 return {
  fromFy,
  toFy:fy,
  carriedAt:meta.carriedAt,
  current
 }
}

export function needsNewYearRollover(books){
 const calFy=financialYear(today())
 const activeFy=books.settings.fy
 if(!calFy||!activeFy)return null
 const activeStart=Number(activeFy.split('-')[0])
 const calStart=Number(calFy.split('-')[0])
 if(calStart>activeStart)return {fromFy:activeFy,toFy:calFy}
 return null
}
