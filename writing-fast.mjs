// Conservative offline text tools. Each route matches a whole, explicit
// instruction. Never ask a tiny model to pretend to access outside services.
export const OUT_OF_SCOPE_REPLY='I can’t do that.';

export function unsupportedAction(prompt) {
  let s=prompt.trim().replace(/[.?!]+$/,'').toLowerCase().replace(/’/g,"'");
  s=s.replace(/^(?:(?:could|can|would|will) you\s+|please\s+|i need you to\s+|i want you to\s+)+/,'');
  s=s.replace(/\s+please$/,'').trim();
  // Meta-questions, drafts, and instructions are supported writing, not actions.
  // Match only the action verb at the beginning, not a topic inside the prompt.
  if(/^(?:send|forward|text|email|call|ring|phone|message|dm)\s+(?:an?\s+(?:email|text|message)\s+to\s+|(?:this|it|the file|my file)\s+to\s+)?(?:me\b|my\b|us\b|him\b|her\b|them\b|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b)/.test(s))return true;
  if(/^(?:send|forward|email|text|message|dm)\s+(?:this|it|that|the (?:file|draft|email|message)|(?:an?|my) (?:email|text|message))\s+to\s+(?:[a-z][a-z.'-]*(?:\s+[a-z][a-z.'-]*){0,4})$/.test(s))return true;
  if(/^(?:play|start|pause|stop)\s+(?:me\s+)?(?:a song|the music|my playlist|the radio)\b/.test(s))return true;
  if(/^(?:what(?:'s| is) the |check (?:the )?)weather(?: like)? (?:in|near|for|at)\s+\S/.test(s))return true;
  if(/^(?:book|reserve|purchase|buy|order|cancel|schedule)\s+(?:me\s+)?(?:an?|the|my|this)\s+(?:flights?|tickets?|hotel(?: room)?|table|reservation|appointment|meeting|ride|taxi|product|order|subscription)\b/.test(s))return true;
  if(/^(?:upload|post|publish|share)\s+(?:this|it|that|the file|my file|my photo|a photo|a video)\s+(?:on|to|in)\s+(?:instagram|facebook|youtube|tiktok|github|slack|discord|my (?:account|profile))\b/.test(s))return true;
  if(/^(?:browse|search|look up|check|scan)\s+(?:the (?:internet|web)|my (?:inbox|emails?|calendar|contacts|bank account))\b/.test(s))return true;
  if(/^(?:(?:show|give|tell|find)(?:\s+me)?\s+|what(?:'s| is)\s+|check\s+)?(?:the\s+)?(?:latest headlines|breaking news|live scores?|current stock price|weather (?:right )?now|today'?s weather)(?:\s|$)/.test(s))return true;
  if(/^(?:open|access|read|change|delete|remove|unlock|restart|shut down)\s+(?:my |the )?(?:camera|microphone|inbox|account|calendar|browser tabs|settings|computer|phone|local drive|hard drive)\b/.test(s))return true;
  if(/^(?:install|uninstall|update|download)\s+(?:an?|the|my|this)\s+(?:app|application|program|game|browser extension|apk|driver)\b/.test(s))return true;
  return false;
}

const edits=new Map(Object.entries({
  'teh':'the','hte':'the','thier':'their','recieve':'receive','recieved':'received',
  'becuase':'because','seperate':'separate','definately':'definitely',
  'occured':'occurred','tommorow':'tomorrow','enviroment':'environment',
  'adress':'address','untill':'until','exampel':'example','arguement':'argument',
}));

function unambiguousProofread(body){
  const fixes=s=>s.replace(/[\t ]{2,}/g,' ')
    .replace(/[\t ]+([,;!?])/g,'$1')
    .replace(/\b(?:teh|hte|thier|recieve|recieved|becuase|seperate|definately|occured|tommorow|enviroment|adress|untill|exampel|arguement)\b/gi,(word,offset,whole)=>{
      // Preserve all-caps and title-cased proper-looking names except at sentence starts.
      const title=word[0]===word[0].toUpperCase();
      if(word===word.toUpperCase()||(title&&!/(?:^|[.!?]\s*)$/.test(whole.slice(0,offset))))return word;
      const replacement=edits.get(word.toLowerCase());
      return title?replacement[0].toUpperCase()+replacement.slice(1):replacement;
    });
  // Quoted material, URLs, Markdown code spans, and handles are left untouched.
  const opaque=/(\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\n\x60]*\x60|“[^”]*”|"[^"\n]*"|https?:\/\/[^\s]+|[@#][\p{L}\p{N}_]+)/gu;
  return body.split(opaque).map((part,i)=>i%2?part:fixes(part)).join('');
}
const LEAD=/^(?:please\s+|(?:can|could|would) you\s+)?/i;
function extractSentences(body){
  if(typeof Intl.Segmenter==='function')
    return [...new Intl.Segmenter('en',{granularity:'sentence'}).segment(body)].map(x=>x.segment.trim()).filter(Boolean);
  return (body.match(/[^.!?]+(?:[.!?]+|$)/g)??[]).map(s=>s.trim()).filter(Boolean);
}

export function instantWriting(prompt){
  const s=prompt.trim().replace(LEAD,'');
  // Generate a draft from the exact recipient and reason, without inventing
  // events or claiming to send it. Avoid silently ignoring extra conditions.
  const thanks=s.replace(/[.!?]+$/,'').match(/^(?:write|draft|compose) (?:me )?(?:a|one) (?:(short|brief|quick|formal) )?(?:thank[- ]you (?:note|text|message|email)|(?:note|text|message|email) (?:to thank|thanking)) (?:to )?([\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*){0,2}) for ([\p{L}\p{N}][\p{L}\p{N} '’&-]{1,100})$/iu);
  if(thanks&&!/\b(?:without|mention|ignore|but|using|tone|in the style|do not|don['’]t)\b/i.test(thanks[3])){
    const [,tone,name,reason]=thanks;
    return tone?.toLowerCase()==='formal'
      ? name+', thank you for '+reason+'. Your help was greatly appreciated.'
      : name+', thank you for '+reason+'. I really appreciate it!';
  }
  // Transform literal supplied text. No inferred meaning, text added, or details dropped.
  const split=s.match(/^([^:\n]{3,150}):\s*([\s\S]{1,3500})$/);
  if(!split)return null;
  const cmd=split[1].trim(),body=split[2].trim();
  if(!body)return null;
  if(/^(?:proofread(?: this)?|fix (?:only )?(?:the )?(?:typos|spelling)(?: in this)?)(?: (?:without changing (?:the )?(?:meaning|wording|facts)|only))?$/i.test(cmd)){
    const corrected=unambiguousProofread(body);
    return corrected===body?'No clear typos found.':corrected;
  }
  const capitalization=cmd.match(/^(?:make|put|convert|change) (?:this|the following) (?:to |in |into )?(uppercase|lowercase)$/i);
  if(capitalization)return capitalization[1].toLowerCase()==='uppercase'?body.toUpperCase():body.toLowerCase();
  if(/^(?:clean up|fix|normalize|remove)(?: the)? (?:extra )?(?:spacing|spaces|whitespace)(?: in this)?$/i.test(cmd))return body.split('\n').map(line=>line.trim().replace(/[\t ]{2,}/g,' ')).join('\n');
  if(/^(?:turn|convert|format|put) (?:this|the following|these sentences) (?:into|as) (?:a |an )?(?:bullet list|bullet points|bullets)$/i.test(cmd)) {
    if(/^\s*[-*•]\s/m.test(body))return null;
    const rows=body.includes('\n')?body.split(/\n+/).map(s=>s.trim()).filter(Boolean):extractSentences(body);
    return rows.map(s=>'• '+s).join('\n');
  }
  if(/^(?:count the words(?: in this)?|word count|how many words(?: are(?: there)? in this)?)$/i.test(cmd)){
    const words=body.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)??[];
    return words.length+' '+(words.length===1?'word':'words')+'.';
  }
  return null;
}

export function writingGeneration(prompt,{paragraph=false,compact=false,retry=false}={}){
  const s=prompt.trim();
  const long=/\b(?:long|detailed|lengthy|comprehensive|multi[- ]paragraph)\b|\b(?:[1-9]\d{2,}|[5-9]\d)\s+words\b|\b(?:[5-9]|\d\d+)\s+sentences\b/i.test(s);
  const concise=/\b(?:short|brief|concise|quick|one to three sentences|(?:one|two|three|[123]) sentences?|(?:a|one) sentence)\b/i.test(s);
  const task=/^(?:please\s+|(?:could|can|would) you\s+)?(?:write|draft|compose|rewrite|revise|explain|describe|summari[sz]e|give me)\b/i.test(s);
  const formalShort=!long&&(paragraph||task&&concise);
  const max_new_tokens=formalShort
    ? (compact?(retry?144:112):(retry?184:144))
    : (paragraph?(compact?208:320):(compact?112:192));
  return {max_new_tokens, instruction:formalShort
    ? 'Answer in one to three complete sentences unless the prompt specifies another length. Start directly with the answer; stop when it is complete.'
    : ''};
}
