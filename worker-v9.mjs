import {CACHE_NAME,cacheWeights,desktop,mobile,modelURL} from './model-cache-v9.mjs';
let model,active;
function state(phase,status,percent){if(active)postMessage({id:active.id,phase,status,percent});}
async function load(compact){
  const profile=compact?mobile:desktop;
  let cache;
  try{cache=await globalThis.caches?.open(CACHE_NAME);}catch{}
  if(!cache)throw Error('Model storage is unavailable. Open Don in a regular browser tab, not private browsing.');
  let adapter=null;
  if(!compact&&navigator.gpu){try{adapter=await navigator.gpu.requestAdapter();}catch{}}
  const {pipeline,env,TextStreamer,InterruptableStoppingCriteria}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;
  env.useBrowserCache=true;
  env.backends.onnx.wasm.numThreads=1;
  // Reuse weights from the previous GPU build if already saved. New installs
  // use one portable q4 file so a GPU failure does not require a second download.
  const dtype=adapter?.features.has('shader-f16')&&await cache.match(modelURL(profile,'q4f16'))?'q4f16':'q4';
  const path=modelURL(profile,dtype);
  await cacheWeights(cache,path,{update({phase,percent}){
    if(phase==='retry')state('download','Connection interrupted. Retrying once…');
    if(phase==='download')state('download',compact?'Downloading the phone model…':'Downloading the chat model…',percent);
    if(phase==='cached')state('starting','Loading the saved model…');
    if(phase==='saved')state('starting','Download saved. Starting Don…');
  }});
  const make=(device,format)=>pipeline('text-generation',profile.model,{
    dtype:format,device,revision:profile.revision,
  });
  let generator;
  if(adapter){
    try{generator=await make('webgpu',dtype);}catch(e){
      if(dtype==='q4f16')throw Error('This device could not start the saved graphics model. Try the smaller model.');
      state('starting','Graphics unavailable. Starting the same saved model on CPU…');
    }
  }
  if(!generator)generator=await make('wasm','q4');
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
      max_new_tokens:data.compact?112:192,return_full_text:false,
      repetition_penalty:1.14,no_repeat_ngram_size:4,
      ...(data.compact?{do_sample:true,temperature:0.62,top_p:0.91}:{do_sample:false}),
      stopping_criteria:new InterruptableStoppingCriteria(),streamer,
    });
    send({done:true,text:results[0].generated_text});
  }catch(e){
    const message=e.message||'Unable to start the model.';
    const network=e.code==='MODEL_NETWORK'||/failed to fetch|networkerror|load failed|failed to load resource/i.test(message);
    send({error:network&&e.code!=='MODEL_NETWORK'?'Don couldn’t reach its model files. Check your connection and try again.':message,network});
  }finally{active=null;}
};
