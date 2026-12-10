export function integer(n){if(!Number.isSafeInteger(n))throw Error('Amount exceeds safe integer range');return n}
export function decimal(value,places=2){const s=String(value).trim();if(!new RegExp(`^-?\\d+(?:\\.\\d{1,${places}})?$`).test(s))throw Error(`Use a number with at most ${places} decimal places`);const negative=s.startsWith('-');const [whole,frac='']=s.replace('-','').split('.');const n=BigInt(whole)*10n**BigInt(places)+BigInt(frac.padEnd(places,'0'));return integer(Number(negative?-n:n))}
export function rounded(n,d){n=BigInt(n);d=BigInt(d);if(d<=0n)throw Error('Invalid divisor');return integer(Number(n<0n?-((-n+d/2n)/d):(n+d/2n)/d))}
export const multiply=(a,b,d)=>rounded(BigInt(a)*BigInt(b),d)
export function fixed(n,places=2){integer(n);const s=String(Math.abs(n)).padStart(places+1,'0');return `${n<0?'-':''}${s.slice(0,-places)}.${s.slice(-places)}`}
export function money(n){const [whole,frac]=fixed(n).split('.');const neg=whole.startsWith('-');const digits=whole.replace('-','');const last=digits.slice(-3),head=digits.slice(0,-3).replace(/\B(?=(\d{2})+(?!\d))/g,',');return `${neg?'-':''}${head?head+',':''}${last}.${frac}`}
export function calculate(lines,interstate=false,round=true){
 const result=lines.map(line=>{const qty=decimal(line.qty,3),rate=decimal(line.rate),disc=decimal(line.disc||'0'),tax=decimal(line.tax||'0');if(qty<=0||rate<0||disc<0||disc>10000||tax<0||tax>10000)throw Error('Invalid quantity, rate, discount or GST');const gross=multiply(qty,rate,1000),discount=multiply(gross,disc,10000),net=gross-discount;const totalTax=multiply(net,tax,10000);const cgst=interstate?0:rounded(totalTax,2),sgst=interstate?0:totalTax-cgst,igst=interstate?totalTax:0;return {...line,qtyMilli:qty,ratePaise:rate,net,discount,cgst,sgst,igst,total:integer(net+totalTax)}})
 const sum=k=>integer(result.reduce((n,r)=>integer(n+r[k]),0));const net=sum('net'),cgst=sum('cgst'),sgst=sum('sgst'),igst=sum('igst'),unrounded=integer(net+cgst+sgst+igst),total=round?integer(rounded(unrounded,100)*100):unrounded;return {lines:result,net,cgst,sgst,igst,discount:sum('discount'),rounding:total-unrounded,total}
}
export function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value)throw Error('Invalid date');return value}
export const displayDate=s=>s?s.split('-').reverse().join('/'):'—'
