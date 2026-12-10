import {decimal,multiply,integer} from './money.js'
export function evaluate(text){const tokens=text.match(/\d+(?:\.\d{1,2})?|[()+*/-]/g)||[];if(tokens.join('')!==text.replace(/\s/g,''))throw Error('Use numbers (up to 2 decimals), + − * / and parentheses');let i=0
 function atom(){const t=tokens[i++];if(t==='-')return -atom();if(t==='+')return atom();if(t==='('){const n=expression();if(tokens[i++]!==')')throw Error('Missing closing parenthesis');return n}if(!t||!/^\d/.test(t))throw Error('Expected number');return decimal(t)}
 function term(){let n=atom();while(['*','/'].includes(tokens[i])){const op=tokens[i++],b=atom();if(op==='/'&&b===0)throw Error('Division by zero');n=op==='*'?multiply(n,b,100):multiply(n,100*(b<0?-1:1),Math.abs(b))}return n}
 function expression(){let n=term();while(['+','-'].includes(tokens[i])){const op=tokens[i++],b=term();n=integer(op==='+'?n+b:n-b)}return n}
 const result=expression();if(i!==tokens.length)throw Error('Unexpected input');return result
}
export function evaluateScientific(text,{deg=true,ans=0}={}){
 const src=String(text||'').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/π/g,'pi').replace(/√/g,'sqrt')
 const tokens=src.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-zA-Z]+|[()+\-*/^%!]/g)||[]
 if(tokens.join('')!==src.replace(/\s+/g,''))throw Error('Invalid character in expression')
 let i=0
 const toRad=x=>deg?(x*Math.PI)/180:x
 const fromRad=x=>deg?(x*180)/Math.PI:x
 const fact=n=>{if(!Number.isInteger(n)||n<0||n>170)throw Error('Factorial requires integer 0..170');let r=1;for(let k=2;k<=n;k++)r*=k;return r}
 const fns={
  sin:x=>Math.sin(toRad(x)),cos:x=>Math.cos(toRad(x)),tan:x=>Math.tan(toRad(x)),
  asin:x=>fromRad(Math.asin(x)),acos:x=>fromRad(Math.acos(x)),atan:x=>fromRad(Math.atan(x)),
  sqrt:x=>{if(x<0)throw Error('Square root of negative');return Math.sqrt(x)},
  cbrt:x=>Math.cbrt(x),
  log:x=>{if(x<=0)throw Error('Logarithm domain error');return Math.log10(x)},
  ln:x=>{if(x<=0)throw Error('Logarithm domain error');return Math.log(x)},
  abs:x=>Math.abs(x),exp:x=>Math.exp(x),fact,floor:Math.floor,ceil:Math.ceil,round:Math.round
 }
 function primary(){
  const t=tokens[i++]
  if(!t)throw Error('Unexpected end of expression')
  if(t==='-')return -power()
  if(t==='+')return power()
  if(t==='('){const v=expr();if(tokens[i++]!==')')throw Error('Missing closing parenthesis');return v}
  if(/^(?:\d|\.)/.test(t))return Number(t)
  const low=t.toLowerCase()
  if(low==='pi')return Math.PI
  if(low==='e')return Math.E
  if(low==='ans')return Number(ans)||0
  if(fns[low]){
   if(tokens[i]!=='(')throw Error(`Expected ( after ${t}`)
   i++
   const arg=expr()
   if(tokens[i++]!==')')throw Error('Missing closing parenthesis')
   return fns[low](arg)
  }
  throw Error(`Unknown token: ${t}`)
 }
 function postfix(){
  let v=primary()
  while(tokens[i]==='!'||tokens[i]==='%'){
   const op=tokens[i++]
   v=op==='!'?fact(v):v/100
  }
  return v
 }
 function power(){
  const base=postfix()
  if(tokens[i]==='^'){i++;return Math.pow(base,power())}
  return base
 }
 function term(){
  let v=power()
  while(tokens[i]==='*'||tokens[i]==='/'){
   const op=tokens[i++],b=power()
   if(op==='/'&&b===0)throw Error('Division by zero')
   v=op==='*'?v*b:v/b
  }
  return v
 }
 function expr(){
  let v=term()
  while(tokens[i]==='+'||tokens[i]==='-'){
   const op=tokens[i++],b=term()
   v=op==='+'?v+b:v-b
  }
  return v
 }
 const out=expr()
 if(i!==tokens.length)throw Error('Unexpected input')
 if(!Number.isFinite(out))throw Error('Result is not finite')
 return out
}
