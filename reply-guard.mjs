export const HISTORY_VERSION=2;

export function clarifyFragment(input) {
  const s=input.trim();
  if (/^\p{L}[\s.!?…]*$/u.test(s)) {
    const letter=Array.from(s)[0];
    return 'What did you mean by “'+letter+'”?';
  }
  if (/^[.?!…,—–-]+$/u.test(s)) return 'Can you send a little more?';
  return null;
}

export function compactContext(prompt,history) {
  const s=prompt.trim();
  const plainFollowUp=/^(?:and\b|also\b|what about\b|how about\b|why[?.!]?$|again[?.!]?$|try again\b|continue[?.!]?$|go on[?.!]?$)/i;
  const revision=/^(?:please\s+|(?:can|could|would) you\s+)?(?:make|rewrite|revise|shorten|expand|simplify|explain|say|do|translate)\b[\s\S]*\b(?:it|that|this|your (?:answer|reply|draft)|the (?:last|previous) (?:answer|reply|draft))\b/i;
  const dependent=/^(?:(?:please|can you|could you)\s+)*(?:(?:(?:why|how|what|when|where) )?(?:would|will|does|did|do|is|are|can|could|was|were) (?:it|that|those|they|this|your answer)\b|(?:fix|debug|test|optimize|refactor|convert|port|explain)\s+(?:it|that|the (?:above|previous|code|function))\b|(?:now )?add (?:unit )?tests?\b|(?:now )?in (?:python|javascript|typescript|java|rust|go)[.!?]*$)/i;
  const fresh=s.includes('```')||/\b(?:new topic|unrelated question)\b/i.test(s);
  if(fresh)return [];
  if (!dependent.test(s)&&!plainFollowUp.test(s)&&!revision.test(s))return [];
  const pair=history.slice(-2);
  return pair.length===2&&pair[0].role==='user'&&pair[1].role==='assistant'?pair:[];
}

export function corruptOutput(prompt,text){
  const replacements=(text.match(/\ufffd/g)??[]).length;
  if(replacements>=2||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))return true;
  const english=/\b(?:write|explain|rewrite|what|why|how|paragraph|calculate|draft|thanking|sentence)\b/i.test(prompt);
  const language=/\b(?:translat\w*|bilingual|multilingual|Japanese|Chinese|Korean|Arabic|Russian|Greek|Hebrew|Hindi|Thai|Ukrainian)\b/i.test(prompt);
  if(english&&!language){
    const letters=text.match(/\p{L}/gu)??[];
    const unusual=letters.filter(c=>!/\p{Script=Latin}/u.test(c)).length;
    if(unusual>=6&&unusual/letters.length>=0.09)return true;
    if(replacements&&unusual>=3)return true;
  }
  return false;
}

export function cleanDraft(text) {
  return text.trim()
    .replace(/^(?:(?:sure|certainly|of course)[!,.:]?\s*)?(?:here(?:['’]s| is) (?:your|a|the) (?:short |formal )?(?:paragraph|draft|response)\s*:\s*|(?:short |formal )?paragraph\s*:\s*)/i,'');
}

export function screenReply(prompt,answer,topic,formal=false,coding=false) {
  const s=answer.trim();
  if(!s||corruptOutput(prompt,s))return null;
  if (/^(?:to be honest[,\s]+)?(?:this is one of the most challenging questions|i lost the thread|i(?: do not| don['’]t) understand the question)\b/i.test(s))return null;
  if (formal&&/\b(?:could you rephrase|what else can i help|let me know if you(?: need| want)|is there anything else)\b/i.test(s))return null;
  if(formal&&/^(?:I\b|we\b|(?:dear|hi|hello)\b|sure[!,])|\bas an ai\b/i.test(s))return null;
  if(formal&&/\b(?:you|your|yours|we|our|ours|I|me|my)\b/i.test(s))return null;
  if(topic&&/^no thanks\b|^as an ai\b/i.test(s))return null;
  if(topic&&/^[a-z]{4,20}$/i.test(topic)){
    const anchor=topic.toLowerCase().replace(/s$/,'');
    if(!s.toLowerCase().includes(anchor))return null;
  }
  const creative=/\b(?:role[- ]?play|screenplay|stage directions|dialogue|script|short story|fictional scene)\b/i.test(prompt);
  const analysis=/\b(?:analy[sz]e|critique|review|author|narrator|literary|summari[sz]e)\b/i.test(prompt);
  if(!creative&&!analysis&&/["“][^"”\n]{2,120}["”]\s*(?:I |he |she |they )(?:look|looked|turn|turned|smile|smiled|nod|nodded|walk|walked)\b/i.test(s))return null;
  if(!creative && /(?:^|\n)\s*[\[(]\s*(?:smiling|sighs?|laughs?|laughing|pauses?|nods?|stage direction)\s*[\])]/im.test(s))return null;
  if(!creative&&!analysis&&/\b(?:the reader now knows|the author then asks|the narrator (?:then )?says)\b/i.test(s))return null;
  if(!creative&&/(?:'m| am) (?:a )?computer\b[\s\S]{0,150}\b(?:can(?:not|'t)|don['’]t have the ability to)\s+(?:answer|provide responses)/i.test(s))return null;
  const signature=s.match(/\n\s*(?:[Ss]incerely|[Rr]egards|[Bb]est(?: [Rr]egards)?|[Cc]heers),?\s*\n\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*$/);
  if(signature&&!creative&&!prompt.toLowerCase().includes(signature[1].toLowerCase()))return null;
  const prose=coding?s.replace(/```[\s\S]*?```/g,' '):s;
  const words=prose.toLowerCase().match(/[\p{L}\p{N}'’]+/gu)??[], phrases=new Map();
  for(let i=0;i+5<=words.length;i++){
    const key=words.slice(i,i+5).join(' '),seen=(phrases.get(key)??0)+1;
    if(seen>=3&&!creative)return null;
    phrases.set(key,seen);
  }
  return s;
}

export function replyVoice(prompt,format) {
  const explicit = /\b(?:first[- ]person|from my perspective|personal tone|casual tone|in a casual|informal tone|make it casual|(?:a|an) (?:casual|informal) (?:paragraph|essay|draft|summary|report|article))\b/i.test(prompt);
  const draft = ['paragraph','summary'].includes(format) ||
    /\b(?:write|draft|compose|give|create)\b[\s\S]{0,65}\b(?:paragraph|essay|summary|report|article|analysis)\b/i.test(prompt);
  const formal=draft&&!explicit;
  return formal?{
    formal,
    instruction:'You are Don. Provide only the requested draft in a formal, impersonal, third-person style. Do not address or refer to the writer or reader. Stay on the stated topic. Use complete sentences. No greeting, preamble, sign-off, invented quotes, or made-up names. Use only supplied details or well-established facts.',
  }:{
    formal,
    instruction:'You are Don. Keep conversation brief and natural, like a helpful text. Answer the latest question directly. Use earlier messages only for relevant follow-ups. Check the constraints and give the key reason for your answer. Ask one specific question if essential information is missing. Say when unsure. If asked to write something, give the draft itself and follow the requested tone. Use only the facts in the request or well-established facts. No canned intro, invented names, or unasked roleplay.',
  };
}

export function completeParagraph(answer){
  const block=answer.trim().split(/\n\s*\n/)[0]?.trim()??'';
  if(!block)return '';
  const sentences=(typeof Intl.Segmenter==='function'
    ? [...new Intl.Segmenter('en',{granularity:'sentence'}).segment(block)].map(x=>x.segment)
    : block.match(/[^.!?]+(?:[.!?]+[\])'"’”]*|$)/g)??[]).map(x=>x.trim()).filter(Boolean);
  const complete=s=>/[.!?][\])'"’”]*$/.test(s)&&!/(?:\.\.\.|…)$/.test(s);
  while(sentences.length&&!complete(sentences.at(-1)))sentences.pop();
  return sentences.join(' ');
}
