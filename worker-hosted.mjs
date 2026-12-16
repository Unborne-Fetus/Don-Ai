import {CACHE_NAME,modelURL,mobile,desktop} from './model-cache-v9.mjs';
import {cacheHostedWeights,hostedPaths,weightAlias} from './hosted-model.mjs';
const SITE=new URL('./',import.meta.url);
const qwen={...desktop,revision:'22942cb7d7ba4cc81bb4673549ca4d4614469b5e'};
let model,active;
function state(phase,status,percent){if(active)postMessage({id:active.id,phase,status,percent});}
async function load(compact){
  const profile=compact?mobile:qwen;
  let cache;
  try{cache=await globalThis.caches?.open(CACHE_NAME);}catch{}
  if(!cache)throw Error('Model storage is unavailable. Open Don in a regular browser tab, not private browsing.');
  let adapter=null;
  if(!compact&&navigator.gpu){try{adapter=await navigator.gpu.requestAdapter();}catch{}}
  const {pipeline,env,TextStreamer,InterruptableStoppingCriteria}=await import(new URL('./runtime/transformers.min.js',SITE).href);
  env.allowLocalModels=true;
  env.allowRemoteModels=false;
  env.localModelPath=new URL('models/',SITE).href;
  env.backends.onnx.wasm.wasmPaths=new URL('runtime/',SITE).href;
  env.backends.onnx.wasm.numThreads=1;

  // Pick one weight format. A phone keeps the exact model already in its cache.
  // Existing desktop q4 caches can be reused without contacting their old host.
  const oldKey=modelURL(desktop,'q4');
  const keepDesktop=!compact&&Boolean(await cache.match(oldKey));
  const dtype=compact||keepDesktop?'q4':'q8';
  const filename=dtype==='q4'?'model_q4.onnx':'model_quantized.onnx';
  const key=compact?modelURL(mobile,'q4'):keepDesktop?oldKey:hostedPaths(SITE,profile,filename).weight;
  const weights=await cacheHostedWeights({cache,base:SITE,profile,filename,key,update({phase,percent}){
    if(phase==='retry')state('download','Connection interrupted. Retrying a part…');
    if(phase==='download')state('download','Downloading from Don’s site…',percent);
    if(phase==='cached')state('starting','Loading the saved model…');
    if(phase==='saved')state('starting','Download saved. Starting Don…');
  }});
  env.useCustomCache=true;
  env.customCache=weightAlias(weights.path,weights.open,cache,SITE);
  const make=(device)=>pipeline('text-generation',profile.model,{dtype,device,local_files_only:true});
  let generator;
  if(adapter){
    try{generator=await make('webgpu');}catch{
      state('starting','Graphics unavailable. Starting the same saved model on CPU…');
    }
  }
  if(!generator)generator=await make('wasm');
  return {generator,TextStreamer,InterruptableStoppingCriteria};
}
self.onmessage=async ({data})=>{
  if(active)return;
  active={id:data.id};
  const send=payload=>postMessage({id:data.id,...payload});
  try{
    model??=load(data.compact).catch(e=>{model=null;throw e;});
    const {generator,TextStreamer,InterruptableStoppingCriteria}=await model;
    state('writing','Don is typing…');
    const streamer=new TextStreamer(generator.tokenizer,{skip_prompt:true,skip_special_tokens:true,callback_function:token=>send({token})});
    const results=await generator(data.messages,{
      max_new_tokens:data.paragraph?(data.compact?156:256):(data.compact?112:192),return_full_text:false,
      repetition_penalty:1.14,no_repeat_ngram_size:4,
      ...(data.compact?{do_sample:true,temperature:data.formal?0.47:0.62,top_p:0.90}:{do_sample:false}),
      stopping_criteria:new InterruptableStoppingCriteria(),streamer,
    });
    send({done:true,text:results[0].generated_text});
  }catch(e){
    const message=e.message||'Unable to start the model.';
    const network=e.code==='MODEL_NETWORK'||/failed to fetch|networkerror|load failed|failed to load resource/i.test(message);
    send({error:network&&e.code!=='MODEL_NETWORK'?'Don could not load model files from this site. Refresh and try again.':message,network});
  }finally{active=null;}
};
