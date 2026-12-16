import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cacheHostedWeights,hostedPaths,validateManifest,weightAlias} from '../hosted-model.mjs';
const base=new URL('https://example.test/Don-Ai/'), profile={model:'Example/Model',revision:'r1'}, filename='model_q4.onnx';
const paths=hostedPaths(base,profile,filename);
const hash=x=>createHash('sha256').update(x).digest('hex');
const body=['first','second'];
const parts=body.map((text,i)=>({file:filename+'.0'+i+'.part',bytes:text.length,sha256:hash(text)}));
const manifest={model:profile.model,revision:profile.revision,bytes:11,sha256:hash(body.join('')),parts};
function storage(){
  const items=new Map();
  return {match:async key=>items.get(key)?.clone(),put:async(key,res)=>{const data=await res.arrayBuffer();items.set(key,new Response(data,{headers:res.headers}));},items};
}
test('hosting enforces same-origin paths, sizes, revision and unique parts',()=>{
  const valid=validateManifest(manifest,paths.manifest,profile);
  assert.equal(new URL(valid.parts[0].url).origin,base.origin);
  for(const bad of [
    {...manifest,revision:'wrong'}, {...manifest,bytes:9},
    {...manifest,parts:[{...parts[0],file:'https://elsewhere.test/foo'},parts[1]]},
    {...manifest,parts:[parts[0],parts[0]]},
  ])assert.throws(()=>validateManifest(bad,paths.manifest,profile));
});
test('interruption leaves verified parts, then resume only fetches missing parts',async()=>{
  const cache=storage(), log=[];
  const key='https://huggingface.co/Example/Model/resolve/r1/onnx/model_q4.onnx';
  let interrupt=true;
  const fetcher=async url=>{
    log.push(url);
    if(url===paths.manifest)return Response.json(manifest);
    if(url.endsWith('.00.part'))return new Response(body[0]);
    if(url.endsWith('.01.part')&&interrupt)return new Response(null,{status:403});
    if(url.endsWith('.01.part'))return new Response(body[1]);
    throw Error('Unexpected request: '+url);
  };
  const options={cache,base,profile,filename,key,fetcher};
  await assert.rejects(cacheHostedWeights(options),/denied/);
  assert.equal(cache.items.size,2);  // manifest and first chunk
  log.length=0;interrupt=false;
  const result=await cacheHostedWeights(options);
  assert.equal(log.length,1);assert.match(log[0],/\.01\.part$/);
  const aliases=weightAlias(result.path,result.open,cache,base);
  assert.equal(await (await aliases.match(result.path)).text(),'firstsecond');
  log.length=0;
  const again=await cacheHostedWeights(options);
  assert.equal(log.length,0);
  assert.equal(await (await again.open()).text(),'firstsecond');
});
test('existing complete compact cache works with no request and corrupted parts are rejected',async()=>{
  const cache=storage(), key='https://huggingface.co/Example/Model/resolve/r1/onnx/model_q4.onnx';
  await cache.put(key,new Response('legacy saved'));
  const working=await cacheHostedWeights({cache,base,profile,filename,key,fetcher:()=>{throw Error('must not download');}});
  assert.equal(await (await working.open()).text(),'legacy saved');
  cache.items.clear();
  const fetcher=async url=>url===paths.manifest?Response.json(manifest):new Response('wrong');
  await assert.rejects(cacheHostedWeights({cache,base,profile,filename,key,fetcher}),/checksum/);
  assert.equal(cache.items.size,1);
});
