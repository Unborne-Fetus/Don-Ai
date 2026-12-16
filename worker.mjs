let model;
let active;
const labels = ['Downloading chat model','Starting chat model'];
function report(p) {
  if (!['progress','initiate','done','ready'].includes(p.status)) return;
  const pct=Number.isFinite(p.progress) ? ' '+Math.floor(p.progress)+'%' : '';
  postMessage({id:active.id,status:labels[p.status==='ready'?1:0]+pct+'…'});
}
async function load() {
  const {pipeline,env,TextStreamer,InterruptableStoppingCriteria} = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;
  env.backends.onnx.wasm.numThreads=1;
  const make=(device,dtype='q4')=>pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{dtype,device,progress_callback:report});
  let generator;
  if(navigator.gpu) {
    try { const adapter=await navigator.gpu.requestAdapter(); if(adapter)generator=await make('webgpu',adapter.features.has('shader-f16')?'q4f16':'q4'); } catch {
      postMessage({id:active.id,status:'GPU unavailable; using the slower CPU mode…'});
    }
  }
  if(!generator) generator=await make('wasm');
  return {generator, TextStreamer, InterruptableStoppingCriteria};
}
self.onmessage=async ({data})=>{
  if(data.cancel){ if(active?.id===data.id){active.canceled=true;active.stop?.interrupt();} return; }
  if(active)return;
  active={id:data.id,canceled:false};
  const send=payload=>postMessage({id:data.id,...payload});
  try{
    model??=load().catch(e=>{model=null;throw e;});
    const {generator,TextStreamer,InterruptableStoppingCriteria}=await model;
    if(!active.canceled) {
      active.stop=new InterruptableStoppingCriteria();
      send({status:'Writing locally…'});
      const streamer=new TextStreamer(generator.tokenizer,{skip_prompt:true,skip_special_tokens:true,callback_function:token=>send({token})});
      const results=await generator(data.messages,{max_new_tokens:320,do_sample:false,return_full_text:false,stopping_criteria:active.stop,streamer});
      if(!active.canceled)send({done:true,text:results[0].generated_text});
    }
    if(active.canceled)send({stopped:true});
  } catch(e){send({error:e.message||'Unable to start the model.'});} finally{active=null;}
};
