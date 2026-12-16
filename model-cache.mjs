export const CACHE_NAME='transformers-cache';
export const desktop={model:'onnx-community/Qwen2.5-0.5B-Instruct',mobile:false};
export const mobile={model:'HuggingFaceTB/SmolLM2-135M-Instruct',revision:'1aa2c784701448c41116d0470738b551c29a99d2',mobile:true};
export const modelURL=({model,revision='main'},dtype)=>'https://huggingface.co/'+model+'/resolve/'+revision+'/onnx/model_'+dtype+'.onnx';

// Commit the network stream to disk before the runtime allocates model memory.
// Transformers.js v3.8.1 uses this same cache name and canonical URL as the key.
export async function cacheWeights(cache,url,{fetcher=fetch,update=()=>{}}={}){
  if(await cache.match(url)){update({phase:'cached'});return 'cached';}
  update({phase:'download',percent:null});
  const response=await fetcher(url);
  if(response.status!==200||!response.body)throw Error('Model download failed ('+response.status+'). Try again on Wi-Fi.');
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
