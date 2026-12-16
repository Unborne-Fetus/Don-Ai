import {calculate,expressionFromPrompt} from './core.mjs';

const NUMBER='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
const UNIT='seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|millimeters?|mm|centimeters?|cm|meters?|metres?|m|kilometers?|kilometres?|km|milligrams?|mg|grams?|g|kilograms?|kg';
const units=new Map();
for(const [group,factor,singular,alias] of [
  ['time',1,'second','seconds sec secs'],['time',60,'minute','minutes min mins'],['time',3600,'hour','hours hr hrs'],['time',86400,'day','days'],
  ['length',0.001,'millimeter','millimeters mm'],['length',0.01,'centimeter','centimeters cm'],['length',1,'meter','meters metre metres m'],['length',1000,'kilometer','kilometers kilometre kilometres km'],
  ['mass',0.001,'milligram','milligrams mg'],['mass',1,'gram','grams g'],['mass',1000,'kilogram','kilograms kg'],
])for(const name of [singular,...alias.split(' ')])units.set(name,{group,factor,singular});

const round=value=>Number(value.toPrecision(12));
function convert(raw,from,to){
  const a=units.get(from),b=units.get(to);
  if(!a||!b||a.group!==b.group)return 'Those units measure different things.';
  const n=round(Number(raw)*a.factor/b.factor);
  if(!Number.isFinite(n))return 'That value is too large to convert.';
  return String(n)+' '+b.singular+(Math.abs(n)===1?'':'s');
}
const safeNumber=s=>Number.isFinite(Number(s))&&Math.abs(Number(s))<=1e12;

export function practicalMath(prompt){
  if(prompt.length>160)return null;
  const s=prompt.trim().toLowerCase().replace(/[?!]+\s*$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:what(?:['’]s| is| does)|calculate|work out|evaluate|compute)\s+)/,'')
    .replace(/(?:\s+equal|\s+equals)$/,'')
    .replace(/(\d),(?=\d{3}(?:,|\D|$))/g,'$1');
  const numeric=s.match(new RegExp('^('+NUMBER+')\\s*(?:%|percent)\\s+(of|off)\\s*(\\$?)\\s*('+NUMBER+')$'));
  if(numeric&&safeNumber(numeric[1])&&safeNumber(numeric[4])){
    const pct=Number(numeric[1])/100,amount=Number(numeric[4]);
    const value=numeric[2]==='of'?amount*pct:amount*(1-pct);
    return numeric[3]?'$'+value.toFixed(2):String(round(value));
  }
  const change=s.match(new RegExp('^(increase|decrease)\\s+(\\$?)\\s*('+NUMBER+')\\s+by\\s+('+NUMBER+')\\s*(?:%|percent)$'));
  if(change&&safeNumber(change[3])&&safeNumber(change[4])){
    const n=Number(change[3])*(1+(change[1]==='decrease'?-1:1)*Number(change[4])/100);
    return change[2]?'$'+n.toFixed(2):String(round(n));
  }
  const root=s.match(new RegExp('^(?:the\\s+)?(?:square root of|sqrt\\s*\\()\\s*('+NUMBER+')\\s*\\)?$'));
  if(root&&safeNumber(root[1]))return Number(root[1])<0?'There is no real square root for that number.':String(round(Math.sqrt(Number(root[1]))));
  const split=s.match(new RegExp('^(?:split|divide)\\s+\\$\\s*('+NUMBER+')\\s+(?:among|between|by)\\s+(\\d+)\\s*(?:people|persons|ways)?$'));
  if(split&&safeNumber(split[1])&&safeNumber(split[2])){
    const cents=Math.round(Number(split[1])*100),count=Number(split[2]);
    if(!count)return 'The amount cannot be split among zero people.';
    const each=cents/count;
    return '$'+(each/100).toFixed(2)+' each'+(Number.isInteger(each)?'.':' (rounded to the nearest cent).');
  }
  const direct=s.match(new RegExp('^(?:convert\\s+)?('+NUMBER+')\\s+('+UNIT+')\\s+(?:to|in)\\s+('+UNIT+')$'));
  if(direct&&safeNumber(direct[1]))return convert(direct[1],direct[2],direct[3]);
  const inverse=s.match(new RegExp('^how many\\s+('+UNIT+')\\s+(?:(?:are )?in)\\s+('+NUMBER+')\\s+('+UNIT+')$'));
  if(inverse&&safeNumber(inverse[2]))return convert(inverse[2],inverse[3],inverse[1]);
  if(!/\b(?:times|plus|minus|multiplied by|divided by)\b/.test(s))return null;
  const op=s.replace(/\b(?:times|multiplied by)\b/g,'*').replace(/\bdivided by\b/g,'/').replace(/\bplus\b/g,'+').replace(/\bminus\b/g,'-');
  const expression=expressionFromPrompt(op);
  if(expression===null)return null;
  try{return String(calculate(expression));}
  catch(e){return e.message;}
}
