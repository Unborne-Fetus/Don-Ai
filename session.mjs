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
    return {entries,history,profileChoice:['large','compact'].includes(x.profileChoice)?x.profileChoice:null,historyVersion:Number.isInteger(x.historyVersion)?x.historyVersion:0,started:Number.isFinite(x.started)&&x.started>0&&x.started<=Date.now()?x.started:0,draft:typeof x.draft==='string'?x.draft.slice(0,4000):'',
      inflight:typeof x.inflight==='object'&&x.inflight!==null
        ? {question:typeof x.inflight.question==='string'?x.inflight.question.slice(0,4000):'',phase:x.inflight.phase}
        : null,compact:x.compact===true};
  }catch{return {};}
}
export function saveSession(store,state){
  try{store.setItem(SESSION_KEY,JSON.stringify(state));}catch{}
}
