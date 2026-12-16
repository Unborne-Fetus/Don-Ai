import {fetchModelResponse} from './model-cache-v9.mjs';

const LIMIT_BYTES=950_000_000;
const LIMIT_PART=16*1024*1024;
const SHA256=/^[0-9a-f]{64}$/;

export function hostedPaths(base,profile,filename){
  const weight=new URL('models/'+profile.model+'/onnx/'+filename,base);
  return {weight:weight.href,manifest:weight.href+'.parts.json'};
}

export function validateManifest(value,manifestURL,expected){
  if(!value||typeof value!=='object'||value.model!==expected.model||value.revision!==expected.revision||
     !Number.isSafeInteger(value.bytes)||value.bytes<1||value.bytes>LIMIT_BYTES||
     !SHA256.test(value.sha256)||!Array.isArray(value.parts)||!value.parts.length||value.parts.length>64){
    throw Error('Don’s site returned an invalid model manifest.');
  }
  const base=new URL(manifestURL);
  const keys=new Set();
  let sum=0;
  const parts=value.parts.map(p=>{
    if(!p||typeof p.file!=='string'||!/^model_(?:q4|quantized)\.onnx\.\d{2}\.part$/.test(p.file)||
       !Number.isSafeInteger(p.bytes)||p.bytes<1||p.bytes>LIMIT_PART||!SHA256.test(p.sha256)||keys.has(p.file)){
      throw Error('Don’s site returned an invalid model part.');
    }
    keys.add(p.file);sum+=p.bytes;
    return {...p,url:new URL(p.file,base).href};
  });
  if(sum!==value.bytes)throw Error('The model parts do not add up to the expected size.');
  return {bytes:value.bytes,parts};
}

export function weightAlias(siteWeight,openWeight,cache,base){
  const isWeight=x=>{
    try{return new URL(typeof x==='string'?x:x.url,base).href===siteWeight;}catch{return false;}
  };
  return {match:x=>isWeight(x)?openWeight():cache.match(x),put:(x,value)=>cache.put(x,value)};
}

async function defaultDigest(buffer){return crypto.subtle.digest('SHA-256',buffer);}
function asResponse(body,bytes){
  return new Response(body,{headers:{'content-type':'application/octet-stream','content-length':String(bytes)}});
}
export async function cacheHostedWeights({
  cache,base,profile,filename,key,update=()=>{},
  fetcher=(url)=>fetch(url,{redirect:'error',credentials:'same-origin'}),
  digest=defaultDigest
}){
  const paths=hostedPaths(base,profile,filename);
  if(await cache.match(key)){
    update({phase:'cached'});
    return {path:paths.weight,open:()=>cache.match(key)};
  }
  update({phase:'download',percent:0});
  const options={fetcher,update};
  const manifestKey=paths.manifest+'?rev='+encodeURIComponent(profile.revision);
  const existing=await cache.match(manifestKey);
  const res=existing??await fetchModelResponse(paths.manifest,options);
  let listing;
  try{listing=await res.json();}catch{throw Error('The model manifest from Don’s site is not ready.');}
  const manifest=validateManifest(listing,paths.manifest,profile);
  if(!existing)await cache.put(manifestKey,new Response(JSON.stringify(listing)));
  const parts=manifest.parts.map(p=>({...p,key:p.url+'?sha='+p.sha256}));
  let received=0, fetched=0;
  for(const task of parts){
    const cached=await cache.match(task.key);
    if(!cached){
      const res=await fetchModelResponse(task.url,options);
      const buffer=await res.arrayBuffer();
      if(buffer.byteLength!==task.bytes)throw Error('A model part was incomplete.');
      const hex=Array.from(new Uint8Array(await digest(buffer)),b=>b.toString(16).padStart(2,'0')).join('');
      if(hex!==task.sha256)throw Error('A model part did not match its checksum.');
      try{await cache.put(task.key,asResponse(buffer,task.bytes));}
      catch(e){
        if(e.name==='QuotaExceededError')throw Error('Free browser storage before downloading Don’s model. Already saved parts stay cached.');
        throw Error('The browser could not save a model part. Already saved parts stay cached.');
      }
      fetched++;
    }else{void cached.body?.cancel().catch(()=>{});}
    received+=task.bytes;
    if(fetched)update({phase:'download',percent:Math.min(99,Math.floor(received*100/manifest.bytes))});
  }
  update({phase:fetched?'saved':'cached'});
  const open=async()=>{
    let index=0, reader=null;
    const body=new ReadableStream({
      async pull(controller){
        try{
          while(true){
            if(!reader){
              if(index===parts.length){controller.close();return;}
              const res=await cache.match(parts[index++].key);
              if(!res?.body)throw Error('A cached model part was evicted. Reload Don to restore it.');
              reader=res.body.getReader();
            }
            const result=await reader.read();
            if(result.done){reader.releaseLock();reader=null;continue;}
            controller.enqueue(result.value);
            return;
          }
        }catch(e){controller.error(e);}
      },
      cancel(reason){return reader?.cancel(reason);},
    },{highWaterMark:0});
    return asResponse(body,manifest.bytes);
  };
  return {path:paths.weight,open};
}
