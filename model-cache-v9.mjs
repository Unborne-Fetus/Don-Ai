export const CACHE_NAME='transformers-cache';
export const desktop={model:'onnx-community/Qwen2.5-0.5B-Instruct',mobile:false};
export const mobile={model:'HuggingFaceTB/SmolLM2-135M-Instruct',revision:'1aa2c784701448c41116d0470738b551c29a99d2',mobile:true};
export const modelURL=({model,revision='main'},dtype)=>'https://huggingface.co/'+model+'/resolve/'+revision+'/onnx/model_'+dtype+'.onnx';

const pause=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
export async function fetchModelResponse(url,{fetcher=fetch,update=()=>{},delay=pause}={}){
  for(let attempt=0;attempt<2;attempt++){
    let response;
    try{response=await fetcher(url);}
    catch(err){
      if(err.name==='AbortError')throw err;
      if(attempt===0){update({phase:'retry'});await delay(450);continue;}
      throw Object.assign(Error('The model download could not reach its host. Check your connection and try again.'),{code:'MODEL_NETWORK'});
    }
    if(response.status===200&&response.body)return response;
    const code=response.status;
    await response.body?.cancel().catch(()=>{});
    if(attempt===0&&[408,502,504].includes(code)){update({phase:'retry'});await delay(450);continue;}
    const message=code===429?'The model host is busy. Wait a moment and try again.'
      :code===401||code===403?'The model host denied this download. Check your network access.'
      :'The model host could not send the file ('+code+'). Try again later.';
    throw Object.assign(Error(message),{code:'MODEL_NETWORK'});
  }
}

// Commit the network stream to disk before the runtime allocates model memory.
// Transformers.js v3.8.1 uses this same cache name and canonical URL as the key.
export async function cacheWeights(cache,url,{fetcher=fetch,update=()=>{},delay=pause}={}){
  if(await cache.match(url)){update({phase:'cached'});return 'cached';}
  update({phase:'download',percent:null});
  const response=await fetchModelResponse(url,{fetcher,update,delay});
  const total=Number(response.headers.get('content-length'));
  let received=0,previous=-1;
  const body=response.body.pipeThrough(new TransformStream({
    transform(chunk,stream){
      received+=chunk.byteLength;
      const pct=total>0?Math.min(99,Math.floor(100*received/total)):null;
      if(pct!==previous){update({phase:'download',percent:pct});previous=pct;}
      stream.enqueue(chunk);
    },
  }));
  const headers=new Headers(response.headers);
  headers.delete('content-encoding');
  try{await cache.put(url,new Response(body,{headers}));}
  catch(e){
    if(e.name==='QuotaExceededError')throw Error('Not enough browser storage for the model. Free space or use a regular browser tab.');
    throw Error('Could not finish saving the model. Check storage and your connection, then try again.');
  }
  if(!await cache.match(url))throw Error('The browser did not retain the model download.');
  update({phase:'saved'});
  return 'saved';
}
