export const MIKE_VOICE={
  formal:true,
  instruction:'You are Mike, a strictly formal software engineering assistant. Respond directly and professionally, without small talk, slang, jokes, filler, or a sign-off. For code questions, use the requested language, state material assumptions, and give a minimal complete implementation or a precise diagnosis. Put code inside labeled Markdown fences. Never claim to have run code or inspected a repository. If the necessary code or error is missing, ask for it. If the request exceeds your capabilities, say: I can’t do that.',
};

export function mikeStorage(store,mike){
  if(!mike||!store)return store;
  return {getItem:key=>store.getItem('mike:'+key),setItem:(key,value)=>store.setItem('mike:'+key,value)};
}
export function mikeQuickReply(question){
  const s=question.toLowerCase().trim().replace(/[.?!,]+$/,'');
  if(/^(?:hi|hello|hey|yo)(?:[,\s]+mike)?$/.test(s))return 'Hello. Please provide the code, error message, or technical question you would like me to review.';
  if(/^(?:who are you|what(?: is|'s) your name|are you mike)$/.test(s))return 'I am Mike, the coding mode. I can draft and explain code, check JavaScript syntax, and validate JSON without executing it.';
  if(/^(?:i(?: am|'m) (?:just |still )?(?:playing (?:video )?games|gaming|procrastinating)|what would you tell me if i(?: am|'m) playing (?:video )?games|tell me to stop playing (?:video )?games)$/.test(s))
    return 'Please stop playing games. Return to the task at hand.';
  if(/^(?:thanks|thank you|thx)(?:[,\s]+mike)?$/.test(s))return 'You are welcome.';
  if(/^(?:(?:are you )?ready|are you ready to (?:do|solve) the problem)$/.test(s))return 'Please provide the problem, including any inputs, expected output, and constraints.';
  return null;
}

const fence=String.fromCharCode(96).repeat(3);
export function codeBlock(language,code){return fence+language+'\n'+code.trim()+'\n'+fence;}
export function codeParts(text){
  const re=new RegExp(fence+'([a-zA-Z0-9_+.-]*)[\\t ]*\\n([\\s\\S]*?)\\n'+fence,'g');
  let at=0;
  const parts=[];
  for(const m of text.matchAll(re)){
    if(m.index>at)parts.push({text:text.slice(at,m.index)});
    parts.push({language:m[1]||'text',code:m[2]});at=m.index+m[0].length;
  }
  if(at<text.length)parts.push({text:text.slice(at)});
  return parts;
}
function inspectRequest(prompt){
  let question=prompt.trim().replace(/\r\n?/g,'\n');
  // Infer the language only for explicit syntax requests with a labeled block.
  const block=question.indexOf(fence);
  if(block>0){
    const heading=question.slice(0,block).trim();
    const body=question.slice(block);
    const label=body.slice(3).match(/^(js|javascript|mjs|json)[ \t]*\n/i);
    const check=/^(?:(?:please|can you|could you)\s+)*(?:(?:check|validate|parse)(?: (?:this|my|the))?(?: (?:code|syntax))?(?: for syntax errors)?|is this valid|(?:are there any )?syntax errors)[?:.]?$/i;
    if(label&&check.test(heading))question='check '+label[1]+': '+body;
  }
  const top=question.match(/^(?:(?:please|can you|could you|would you)\s+)*(validate|parse|check|format|pretty[- ]print|sort keys in)\s+(?:the\s+)?(?:syntax\s+(?:of|in)\s+)?(json|javascript|js|mjs)\b(?:\s+(?:for syntax errors|syntax))?(?:\s*:\s*|\s*\n|[?.]?$)/i);
  if(!top)return null;
  const lang=/^json$/i.test(top[2])?'json':'javascript';
  const action=top[1].toLowerCase();
  let code=question.slice(top[0].length).trim();
  if(code.startsWith(fence)){
    const p=codeParts(code);
    if(p.length!==1||p[0].code===undefined)return {error:'Please provide one complete code block.'};
    const label=p[0].language.toLowerCase();
    if(label!=='text'&&!(lang==='json'?label==='json':['js','javascript','mjs'].includes(label)))
      return {error:'The code block language differs from the requested language. Please confirm which language to check.'};
    code=p[0].code;
  }
  if(!code)return {error:'Please paste the '+(lang==='json'?'JSON':'JavaScript')+' you would like me to inspect.'};
  return {action,lang,code};
}
export function mikeInspectorRequest(prompt){return Boolean(inspectRequest(prompt));}
function countJSON(value){
  return Array.isArray(value)?value.length+' top-level item'+(value.length===1?'':'s'):value&&typeof value==='object'
    ? Object.keys(value).length+' top-level key'+(Object.keys(value).length===1?'':'s'):'a top-level '+(value===null?'null':typeof value)+' value';
}
export async function mikeInspect(prompt,loadParser=()=>import('./code-tools/acorn.mjs')){
  const req=inspectRequest(prompt);
  if(!req)return null;
  if(req.error)return req.error;
  const {action,lang,code}=req;
  if(code.length>24000)return 'Please supply a code sample of 24,000 characters or fewer.';
  if(lang==='json'){
    let value;
    try{value=JSON.parse(code);}catch(e){return 'The input is not valid JSON. '+e.message;}
    if(action==='sort keys in'){
      if(!value||typeof value!=='object'||Array.isArray(value))return 'Please provide a top-level JSON object.';
      return 'JSON is valid. A sorted key list is shown below; the source was not changed.\n\n'+codeBlock('json',JSON.stringify(Object.keys(value).sort(),null,2));
    }
    if(action==='format'||action.startsWith('pretty')){
      try{return 'JSON is valid. The formatting is shown below.\n\n'+codeBlock('json',formatJSONSource(code));}
      catch(e){return 'The JSON is valid, but the formatter could not handle its depth.';}
    }
    return 'The JSON is valid and contains '+countJSON(value)+'.';
  }
  if(action==='format'||action.startsWith('pretty')||action==='sort keys in')return 'I can’t do that.';
  try{
    const {parse}=await loadParser();
    parse(code,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true});
    return 'No JavaScript syntax errors were detected. The code was parsed as an ES module, not executed.';
  }catch(e){
    if(e.loc){
      const line=code.split('\n')[e.loc.line-1];
      const col=e.loc.column;
      const start=Math.max(0,col-50);
      const context=line&&!line.includes(fence)?'\n\n'+codeBlock('text','| '+line.slice(start,col+50)+'\n| '+line.slice(start,col).replace(/[^\t]/g,' ')+'^'):'';
      return 'JavaScript syntax error at line '+e.loc.line+', column '+(e.loc.column+1)+': '+e.message.replace(/\s*\(\d+:\d+\)$/,'')+'.'+context;
    }
    return 'The JavaScript parser is unavailable. No syntax check was performed.';
  }
}
// JSON.parse validates the grammar above, but formatting the raw tokens avoids
// rounding an integer or dropping a duplicate key by reserializing its value.
function formatJSONSource(code){
  const tokens=code.match(/"(?:[^"\\]|\\[\s\S])*"|[-.\dEe+]+|true|false|null|[{}\[\]:,]/g)??[];
  let out='',depth=0;
  const indent=()=>'\n'+'  '.repeat(depth);
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i],next=tokens[i+1],prev=tokens[i-1];
    if(t==='{'||t==='['){out+=t;depth++;if(next!=='}'&&next!==']')out+=indent();}
    else if(t==='}'||t===']'){depth--;if(prev!=='{'&&prev!=='[')out+=indent();out+=t;}
    else if(t===',')out+=t+indent();
    else if(t===':')out+=': ';
    else out+=t;
    if(out.length>140000)throw Error('Input nesting is too large to format safely.');
  }
  return out;
}
export function mikeSnippet(prompt){
  const s=prompt.trim().replace(/[.?!]+$/,'');
  if(/^(?:please )?(?:write|show(?: me)?|give(?: me)?)\s+(?:a |an )?(?:python (?:function|snippet|example) (?:to|that) (?:reads?|loads?) (?:a )?json file|(?:read|load) (?:a )?json file in python)$/i.test(s))return 'This function reads UTF-8 JSON and returns the decoded value. Errors propagate to the caller.\n\n'+codeBlock('python',[
    'import json','from pathlib import Path','','def read_json(path):','    with Path(path).open(encoding="utf-8") as file:','        return json.load(file)',
  ].join('\n'));
  if(/^(?:please )?(?:write|show(?: me)?|give(?: me)?)\s+(?:a |an )?(?:javascript|js) (?:function|snippet|example) (?:to|that) (?:fetch(?:es)?|request(?:s)?) json(?: from (?:an? |a given )?url)?$/i.test(s))return 'This function requests JSON and reports unsuccessful HTTP statuses to the caller.\n\n'+codeBlock('javascript',[
    'async function fetchJson(url) {','  const response = await fetch(url);','  if (!response.ok) {','    throw new Error("HTTP " + response.status);','  }','  return response.json();','}',
  ].join('\n'));
  return null;
}
