import {quotationTotals} from './quotation.js'
import {replay,quoteType} from './engine.js'
import {validDate,integer} from './money.js'
export function validateBackup(data){
 if(!data||data.version!==1)throw Error('Unsupported backup version')
 for(const type of ['companies','parties','items','groups','documents','users']){if(!Array.isArray(data[type]))throw Error(`Missing ${type}`);const ids=new Set();for(const row of data[type]){if(!row.id||ids.has(row.id))throw Error(`Invalid or duplicate ${type} ID`);ids.add(row.id)}}
 if(!data.companies.length||!data.companies.some(c=>c.id===data.settings?.companyId)||!/^\d{4}-\d{4}$/.test(data.settings?.fy))throw Error('Invalid company or financial year')
 for(const user of data.users)if(!user.name||!user.salt||!user.hash)throw Error('Invalid user record')
 for(const row of [...data.parties,...data.items])if(!data.companies.some(c=>c.id===row.companyId))throw Error('Orphan master record')
 for(const item of data.items){if(item.expiry)validDate(item.expiry);for(const key of ['openingQtyMilli','costPaise','ratePaise']){integer(item[key]||0);if((item[key]||0)<0)throw Error('Negative item opening or rate')}}
 for(const party of data.parties)integer(party.openingPaise||0)
 for(const d of data.documents){if(!d.number||!d.created)throw Error('Invalid document identity');validDate(d.date);if(d.type===quoteType){validDate(d.validUntil);const p=data.parties.find(p=>p.id===d.partyId),c=data.companies.find(c=>c.id===d.companyId);if(!p||!c)throw Error('Orphan quotation');Object.assign(d,quotationTotals(d.lines,d.returnLines||[],d.partyState!==d.companyState))}if(d.convertedTo&&!data.documents.some(x=>x.id===d.convertedTo&&(x.sourceId===d.id||x.quoteId===d.id)))throw Error('Broken conversion link')}
 return replay(data)
}

function mergeById(currentRows=[],incomingRows=[]){
 const byId=new Map(currentRows.map(r=>[r.id,r]))
 for(const row of incomingRows)byId.set(row.id,row)
 return Array.from(byId.values())
}

export function mergeBackup(current,rawIncoming){
 const incoming=validateBackup(rawIncoming)
 const merged={
  ...current,
  ...incoming,
  version:1,
  companies:mergeById(current.companies,incoming.companies),
  groups:mergeById(current.groups,incoming.groups),
  users:mergeById(current.users,incoming.users),
  parties:mergeById(current.parties,incoming.parties),
  items:mergeById(current.items,incoming.items),
  documents:mergeById(current.documents,incoming.documents),
  directory:mergeById(current.directory,incoming.directory),
  notes:incoming.notes||current.notes||'',
  narrations:incoming.narrations||current.narrations||'',
  printer:incoming.printer||current.printer,
  fyCarryForward:{...(current.fyCarryForward||{}),...(incoming.fyCarryForward||{})},
  settings:incoming.settings||current.settings,
  revision:current.revision
 }
 return replay(merged)
}
