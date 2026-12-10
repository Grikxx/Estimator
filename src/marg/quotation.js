import {calculate,integer} from './money.js'
export function quotationTotals(lines,returnLines=[],interstate=false,returnInterstate=interstate){
 const sale=calculate(lines,interstate),returns=calculate(returnLines,returnInterstate)
 const result={...sale,returnLines:returns.lines,salesTotal:sale.total,returnsTotal:returns.total}
 for(const key of ['net','cgst','sgst','igst','discount','rounding','total'])result[key]=integer(sale[key]-returns[key])
 return result
}
