import {CACHE_NAME,modelURL,mobile,desktop} from './model-cache-v9.mjs';
import {cacheHostedWeights,hostedPaths,weightAlias} from './hosted-model.mjs';
const SITE=new URL('./',import.meta.url);
const qwen={...desktop,revision:'22942cb7d7ba4cc81bb4673549ca4d4614469b5e'};
let model,active,prepared;
let preloading=false;
function state(phase,status,percent){if(active)postMessage({id:active.id,phase,status,percent});}
async function prepare(compact){
  const profile=compact?mobile:qwen;
  let cache;
  try{cache=await globalThis.caches?.open(CACHE_NAME);}catch{}
  if(!cache)throw Error('Model storage is unavailable. Open Don in a regular browser tab, not private browsing.');
  // Pick one weight format. A phone keeps the exact model already in its cache.
  // Existing desktop q4 caches can be reused without contacting their old host.
  const oldKey=modelURL(desktop,'q4');
  const keepDesktop=!compact&&Boolean(await cache.match(oldKey));
  const dtype=compact||keepDesktop?'q4':'q8';
  const filename=dtype==='q4'?'model_q4.onnx':'model_quantized.onnx';
  const key=compact?modelURL(mobile,'q4'):keepDesktop?oldKey:hostedPaths(SITE,profile,filename).weight;
  const fetchParts=()=>cacheHostedWeights({cache,base:SITE,profile,filename,key,update({phase,percent}){
    const report=(status,value)=>{
      if(preloading)postMessage({id:0,phase:'download',status,percent:value});
      else state('download',status,value);
    };
    if(phase==='retry')report('Connection interrupted. Retrying a part…');
    if(phase==='download')report('Downloading '+(compact?'compact':'larger')+' model from Don’s site…',percent);
  }});
  // Tabs on the same site share both the cache and this lock.
  const weights=globalThis.navigator?.locks
    ? await navigator.locks.request('don-model:'+key, fetchParts)
    : await fetchParts();
  return {weights,cache,profile,dtype};
}
function prepareOnce(compact) {
  return prepared??=prepare(compact).catch(error=>{prepared=null;throw error;});
}
async function load(compact){
  const {weights,cache,profile,dtype}=await prepareOnce(compact);
  state('starting','Starting Don with the saved model…');
  const {pipeline,env,TextStreamer,InterruptableStoppingCriteria}=await import(new URL('./runtime/transformers.min.js',SITE).href);
  env.allowLocalModels=true;
  env.allowRemoteModels=false;
  env.localModelPath=new URL('models/',SITE).href;
  env.backends.onnx.wasm.wasmPaths=new URL('runtime/',SITE).href;
  env.backends.onnx.wasm.numThreads=1;
  env.useCustomCache=true;
  env.customCache=weightAlias(weights.path,weights.open,cache,SITE);
  // Use the same tested numeric backend on every browser. Some desktop
  // graphics drivers returned corrupted output without throwing an error.
  const generator=await pipeline('text-generation',profile.model,{
    dtype,device:'wasm',local_files_only:true,
  });
  return {generator,TextStreamer,InterruptableStoppingCriteria};
}
self.onmessage=async ({data})=>{
  if(data.preload){
    if(preloading)return;
    preloading=true;
    try{await prepareOnce(data.compact);postMessage({id:0,ready:true});}
    catch(error){postMessage({id:0,error:error.message||'Unable to save the model.'});}
    finally{preloading=false;}
    return;
  }
  if(active)return;
  active={id:data.id};
  const send=payload=>postMessage({id:data.id,...payload});
  try{
    model??=load(data.compact).catch(e=>{model=null;throw e;});
    const {generator,TextStreamer,InterruptableStoppingCriteria}=await model;
    state('writing',data.retry?'Reworking the paragraph…':'Don is typing…');
    const streamer=new TextStreamer(generator.tokenizer,{skip_prompt:true,skip_special_tokens:true,callback_function:token=>send({token})});
    const results=await generator(data.messages,{
      max_new_tokens:data.paragraph?(data.compact?208:320):(data.compact?112:192),return_full_text:false,
      repetition_penalty:1.14,no_repeat_ngram_size:4,
      ...(data.retry?{do_sample:true,temperature:0.42,top_p:0.85}:data.compact&&!data.formal?{do_sample:true,temperature:0.58,top_p:0.90}:{do_sample:false}),
      stopping_criteria:new InterruptableStoppingCriteria(),streamer,
    });
    send({done:true,text:results[0].generated_text});
  }catch(e){
    const message=e.message||'Unable to start the model.';
    const network=e.code==='MODEL_NETWORK'||/failed to fetch|networkerror|load failed|failed to load resource/i.test(message);
    send({error:network&&e.code!=='MODEL_NETWORK'?'Don could not load model files from this site. Refresh and try again.':message,network});
  }finally{active=null;}
};
