import {mathNumber} from './graph-calc.mjs';
const answer=n=>Number.isFinite(n)&&Math.abs(n)<=1e12 ? mathNumber(n) : null;
const numbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const toNumberWord=s=>s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/g,v=>String(numbers.indexOf(v)));
const positive='(\\d+(?:\\.\\d+)?)';
const item=/^[a-z]+(?:[- ][a-z]+)?$/;
const differs=(a,b)=>a!==b&&!([a+'s',a+'es'].includes(b)||[b+'s',b+'es'].includes(a));
const sumVerb=/^(?:buys?|gets?|finds?|receives?|gains?|collects?|adds?|obtains?)$/;
const countVerb='eats?|loses?|sells?|gives? away|uses?|spends?|removes?|takes? away|buys?|gets?|finds?|receives?|gains?|collects?|adds?|obtains?';
export const wordProblemIntent=text=>/^(?:if\b|calculate\b|solve\b|how (?:many|much|far|long)\b)|\b(?:how (?:many|much|far|long)|what(?: is|’s|'s) the (?:total|difference))\b/i.test(text.trim())&&/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(text);

export function wordMath(text){
  let s=toNumberWord(text.toLowerCase().trim().replace(/[’]/g,"'").replace(/(?<=\d),(?=\d{3}\b)/g,'').replace(/\s+/g,' ').replace(/[.?!]+$/,''));
  if(s.length>380||/\b(?:n't|not|unless|might|either|between|at least|at most)\b/.test(s))return null;
  s=s.replace(/^if\s+/,'');
  let m=s.match(new RegExp('^([a-z][a-z ]{0,26}?) (?:starts? with|had|has|have) '+positive+' ([a-z -]{1,28}?)(?:\\s*[,;.]\\s*|\\s+(?:and|then)\\s+)(.*?)\\s*[,;. ]\\s*(how many(?: [a-z-]+)? (?:does|do|did|are|is|will) .+)$'));
  if(m){
    const subject=m[1].trim(), unit=m[3].trim(), changes=m[4];
    const q=m[5];
    // Only questions about the ending amount. Never infer a different person’s inventory.
    const who=q.match(/(?:does|do|did|will) ([a-z ]{1,26}?) (?:have|has)(?: (?:left|now|remaining|in all|in total))?$/);
    const requestedUnit=q.match(/^how many ([a-z-]+) (?:does|do|did|are|is|will)\b/)?.[1];
    const refers=p=>[subject,'he','she','they','i','we'].includes(p);
    const countEnding=/^how many(?: [a-z-]+)? (?:are|is) (?:left|remaining)(?: now)?$/.test(q);
    if((!countEnding&&(!who||!refers(who[1])))||(requestedUnit&&differs(requestedUnit,unit)))return null;
    let total=Number(m[2]),expr=answer(total);
    if(!item.test(unit)||expr===null)return null;
    const ops=changes.split(/(?:\s*,\s*(?:and |then )?|\s+and (?:then )?|\s+then )/);
    if(ops.length>6)return null;
    for(const op of ops){
      const act=op.trim().match(new RegExp('^(?:([a-z][a-z ]{0,26}?) )?('+countVerb+') '+positive+'(?: (?:more )?([a-z -]{1,28}))?$'));
      if(!act||(act[1]&&!refers(act[1]))||(act[4]&&act[4]!=='more'&&differs(act[4],unit)))return null;
      const qty=Number(act[3]), sign=sumVerb.test(act[2])?1:-1;
      if(answer(qty)===null)return null;
      total+=sign*qty;
      if(total<-1e-10||answer(total)===null)return null;
      expr+=sign===1?' + ':' − ';
      expr+=answer(qty);
    }
    let noun=unit;
    if(!unit.includes(' ')&&!unit.endsWith('s')&&total!==1)noun=unit+'s';
    if(/^[a-z]{3,}s$/.test(unit)&&total===1&&!unit.endsWith('ss'))noun=unit.slice(0,-1);
    return expr+' = '+answer(total)+'. There '+(total===1?'is ':'are ')+answer(total)+' '+noun+' left.';
  }
  m=s.match(new RegExp('^(?:there are |there is )?'+positive+' ([a-z-]+) (?:with |hold(?:ing)? |have )'+positive+' ([a-z-]+) (?:in each|each|per \\2)[,;. ]+how many \\4 (?:are there(?: in (?:total|all))?|in (?:total|all)|altogether)$'));
  if(m){
    const n=Number(m[1])*Number(m[3]);
    if(answer(n)!==null)return m[1]+' × '+m[3]+' = '+answer(n)+' '+m[4]+'.';
  }
  m=s.match(new RegExp('^(?:a |an |the )?([a-z -]{2,22}) (?:travels?|drives?|runs?|rides?|flies?) (?:at )?'+positive+' (mph|km/h|mi/h|m/s|miles per hour|kilometers per hour|meters per second) for '+positive+' (hours?|minutes?|seconds?)[,;. ]+how far (?:does (?:it|he|she) (?:travel|go)|did (?:it|he|she) (?:travel|go))$'));
  if(m){
    const rate=Number(m[2]), time=Number(m[4]), sec=m[3]==='m/s'||m[3]==='meters per second';
    const minutes=m[5].startsWith('minute'),seconds=m[5].startsWith('second');
    const multiplier=sec?(minutes?60:seconds?1:3600):(minutes?1/60:seconds?1/3600:1);
    const distance=answer(rate*time*multiplier);
    if(distance!==null){
      const distanceUnit=sec?'meters':m[3].startsWith('km')||m[3].startsWith('kilo')?'kilometers':'miles';
      return 'Distance = speed × time = '+distance+' '+distanceUnit+'.';
    }
  }
  return null;
}
