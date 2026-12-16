// A conservative rewrite path when a user explicitly says to retain the facts.
export function formalRewrite(prompt){
  const m=prompt.trim().match(/^(?:please\s+)?(?:rewrite|rephrase|revise|put|make)\b([^:\n]{4,110}):\s*([\s\S]{8,3500})$/i);
  if(!m||!/\bformal(?:ly)?\b/i.test(m[1])||!/\b(?:without adding|same facts|keep (?:all )?the facts|don['’]t add|do not add)\b/i.test(m[1]))return null;
  let s=m[2].trim();
  // Quote marks inside the supplied text keep their meaning.
  const replacements=[
    [/\bcan't\b/gi,'cannot'],[/\bwon't\b/gi,'will not'],[/\bdon't\b/gi,'do not'],
    [/\bdidn't\b/gi,'did not'],[/\bisn't\b/gi,'is not'],[/\baren't\b/gi,'are not'],
    [/\bwasn't\b/gi,'was not'],[/\bweren't\b/gi,'were not'],[/\bhasn't\b/gi,'has not'],
    [/\bhaven't\b/gi,'have not'],[/\bcouldn't\b/gi,'could not'],[/\bshouldn't\b/gi,'should not'],
    [/\bkinda\b/gi,'somewhat'],[/\bgonna\b/gi,'going to'],
  ];
  if(!/["“”]/.test(s))for(const [pattern,to] of replacements){
    const curly=new RegExp(pattern.source.replace("'", "['’]"),pattern.flags);
    s=s.replace(curly,from=>from[0]===from[0].toUpperCase()?to[0].toUpperCase()+to.slice(1):to);
  }
  if(/\b(?:one|a) (?:formal )?paragraph\b/i.test(m[1]))s=s.replace(/\s*\n+\s*/g,' ');
  return s;
}

export function thankYouText(prompt){
  const s=prompt.trim().replace(/[.!?]+$/,'');
  const m=s.match(/^(?:please\s+)?(?:write|right|draft)(?:\s+me)?\s+(?:a|one)\s+(?:(?:short|quick)\s+)?(?:text\s+(?:thanking|to thank)|thank[- ]you\s+(?:text|message))\s+[a-z ]{2,36}\s+who\s+helped\s+(me|us)\s+([\p{L}][\p{L} '-]{0,70})$/iu);
  if(!m||/\b(?:don't|without|but do not|in the style of)\b/i.test(m[2]))return null;
  return 'Thanks for helping '+m[1].toLowerCase()+' '+m[2].trim()+'. It made a big difference!';
}
