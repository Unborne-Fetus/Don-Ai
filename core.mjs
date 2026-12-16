export const FILE_LIMIT = 20_000_000;
export const TEXT_LIMIT = 48_000;
export const IMAGE_TYPES = new Set(['png','jpg','jpeg','webp','bmp','gif']);
const TEXT_TYPES = new Set('txt md csv tsv json log xml html css js mjs py c cpp h java yaml yml'.split(' '));
export function classify(file) {
  if (file.size >= FILE_LIMIT) throw Error('Must be smaller than 20 MB.');
  if (!file.size) throw Error('This file is empty.');
  const ext = file.name.split('.').pop().toLowerCase();
  if (IMAGE_TYPES.has(ext)) return 'image';
  if (ext === 'pdf' || ext === 'docx') return ext;
  if (TEXT_TYPES.has(ext)) return 'text';
  throw Error('Unsupported type. Try an image, PDF, DOCX, text, spreadsheet CSV, or source file.');
}
export function clip(text, limit=TEXT_LIMIT) {
  text = text.trim();
  if (!text) throw Error('No readable text was found.');
  return text.length > limit ? text.slice(0,limit) : text;
}
export function expressionFromPrompt(prompt) {
  let s = prompt.trim().replace(/^(?:what is|calculate|evaluate|compute|simplify)\s+/i,'').replace(/[?=]\s*$/,'').trim().replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/\*\*/g,'^');
  return s.length<=180 && /\d/.test(s) && /^[\d.\s()+\-*/%^]+$/.test(s) ? s : null;
}
export function calculate(s) {
  if (!s || s.length>180) throw Error('Enter a shorter expression.');
  const tokens = s.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/%^]|[^\s]/g) ?? [];
  let i=0;
  const precedence = {'+':1,'-':1,'*':2,'/':2,'%':2,'^':4};
  function expr(min) {
    const t=tokens[i++];
    let left;
    if (t==='(') { left=expr(0); if(tokens[i++]!==')') throw Error('Check the parentheses.'); }
    else if(t==='+'||t==='-') left=(t==='-'?-1:1)*expr(3);
    else if(t && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)) left=Number(t);
    else throw Error('Check the expression.');
    while (Object.hasOwn(precedence,tokens[i]) && precedence[tokens[i]]>=min) {
      const op=tokens[i++]; const right=expr(precedence[op]+(op==='^'?0:1));
      switch(op){case '+':left+=right;break;case '-':left-=right;break;case '*':left*=right;break;case '/':left/=right;break;case '%':left%=right;break;case '^':left**=right;break;}
    }
    return left;
  }
  const result=expr(0);
  if(i!==tokens.length) throw Error('Check the expression.');
  if(!Number.isFinite(result)) throw Error('The result is undefined or too large.');
  return Number(result.toPrecision(14));
}
export function snippets(attachments, question, budget=7500) {
  const terms = [...new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g)??[])].filter(x=>!['the','and','this','that','from','please','what','does','about','with','for','you','file'].includes(x));
  return attachments.map(a=>{
    const cap = Math.floor(budget / attachments.length);
    const sections = a.text.match(/[\s\S]{1,900}/g)??[];
    const score = x=>terms.reduce((n,t)=>n+(x.toLowerCase().includes(t)?1:0),0);
    const selected = sections.map((x,i)=>({x,i,s:score(x)})).sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,Math.max(1,Math.floor(cap/900))).sort((a,b)=>a.i-b.i);
    const partial = a.partial || selected.length < sections.length;
    return {name:a.name, kind:a.kind, partial, excerpt:selected.map(x=>x.x).join('\n[section]\n').slice(0,cap)};
  });
}

export function quickReply(text){
  const msg=text.toLowerCase().trim().replace(/[.!?,]+$/,'').trim().replace(/\s+/g,' ');
  if(/^(?:yo|hey|hi|hello|hiya|howdy)(?:[,\s]+don(?: ai)?)?$/.test(msg)){
    return msg.startsWith('yo')?'Yo! What can I help with?':'Hey! What can I help with?';
  }
  if(/^(?:who are you|what(?:'s| is) your name|are you don)$/.test(msg))return 'I’m Don. I can help with quick math, short drafts, and reading files.';
  if(/^(?:(?:are you )?ready|are you ready to (?:do|solve) the problem)$/.test(msg))return 'Ready. Send me the problem.';
  if(/^(?:thanks|thank you|thx)(?:[,\s]+don)?$/.test(msg))return 'Anytime!';
  return null;
}
