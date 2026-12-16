export const SESSION_KEY='don-ai:chat-v2';
export function readSession(store){
  try{
    const x=JSON.parse(store.getItem(SESSION_KEY)??'null');
    if(!x||typeof x!=='object')return {};
    const entries=(Array.isArray(x.entries)?x.entries:[]).slice(-40)
      .filter(x=>Array.isArray(x)&&['You','Don'].includes(x[0])&&typeof x[1]==='string')
      .map(([author,text,note])=>[author,text.slice(0,6000),typeof note==='string'?note.slice(0,150):'']);
    const history=(Array.isArray(x.history)?x.history:[]).slice(-4)
      .filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string')
      .map(({role,content})=>({role,content:content.slice(0,1600)}));
    return {entries,history,profileChoice:['large','compact','enhanced'].includes(x.profileChoice)?x.profileChoice:null,historyVersion:Number.isInteger(x.historyVersion)?x.historyVersion:0,started:Number.isFinite(x.started)&&x.started>0&&x.started<=Date.now()?x.started:0,draft:typeof x.draft==='string'?x.draft.slice(0,4000):'',
      inflight:typeof x.inflight==='object'&&x.inflight!==null
        ? {question:typeof x.inflight.question==='string'?x.inflight.question.slice(0,4000):'',phase:x.inflight.phase}
        : null,compact:x.compact===true};
  }catch{return {};}
}
export function saveSession(store,state){
  try{store.setItem(SESSION_KEY,JSON.stringify(state));}catch{}
}

export function laptopProfile(coding){
  return coding
    ? {model:'onnx-community/Qwen2.5-Coder-1.5B-Instruct',revision:'774cc908b6c2be23bc4e8d4e401e4f8b8fba7daf',size:'1.80 GB'}
    : {model:'onnx-community/Qwen2.5-1.5B-Instruct',revision:'d54957e3af1be04546436e874a60fe386041b244',size:'1.58 GB'};
}
export function restoreProfile(saved,phone){
  const interrupted=['starting','writing','download','checking'].includes(saved.inflight?.phase);
  if(saved.profileChoice==='enhanced')return interrupted?'large':'enhanced';
  if(saved.profileChoice==='compact')return 'compact';
  if(saved.profileChoice==='large')return interrupted?'compact':'large';
  return phone||saved.compact||interrupted?'compact':'large';
}
