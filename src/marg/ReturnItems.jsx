import React from 'react'
import ItemGrid from './ItemGrid'
import {blankLine} from './line'
import {calculate,money} from './money'
export default function ReturnItems({draft,books,patch,onCreateItem}){
 const items=books.items.filter(i=>i.companyId===books.settings.companyId),party=books.parties.find(p=>p.id===draft.partyId),company=books.companies.find(c=>c.id===books.settings.companyId)
 let totals;try{totals=calculate(draft.returnLines||[],party?.state!==company?.state)}catch{ /* Main totals show the validation error. */ }
 return <fieldset className="return-items"><legend>Return Items — deduction from estimate</legend><p>Add items being returned just like sale items. Press * to add a return row.</p><button type="button" tabIndex={-1} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation()}}} onClick={()=>patch({returnLines:[...(draft.returnLines||[]),blankLine()]})}>Add return item (*)</button>{!!draft.returnLines?.length&&<ItemGrid prefix="Return " lines={draft.returnLines} setLines={returnLines=>patch({returnLines})} items={items} totals={totals} onCreateItem={onCreateItem}/>} {totals&&<p className="total">Return credit ₹{money(totals.total)}</p>}</fieldset>
}
