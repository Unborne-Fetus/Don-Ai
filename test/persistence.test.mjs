import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cacheWeights,mobile,modelURL} from '../model-cache.mjs';
import {readSession,saveSession,SESSION_KEY,laptopProfile,restoreProfile} from '../session.mjs';

test('model downloads once, even across a new worker instance',async()=>{
  const key=modelURL(mobile,'q4'), committed=new Map(), states=[];
  const open=()=>({match:async key=>committed.has(key)?new Response(committed.get(key)):undefined,
    put:async(key,response)=>committed.set(key,await response.text())});
  let calls=0;
  const opts={fetcher:async()=>{calls++;return new Response('model-bytes',{headers:{'content-length':'11'}});},update:s=>states.push(s)};
  assert.equal(await cacheWeights(open(),key,opts),'saved');
  assert.equal(committed.get(key),'model-bytes');
  assert.equal(await cacheWeights(open(),key,opts),'cached');
  assert.equal(calls,1);assert.equal(states.at(-2).phase,'saved');assert.equal(states.at(-1).phase,'cached');
});
test('storage failure does not claim weights are saved or retry secretly',async()=>{
  let calls=0;
  await assert.rejects(cacheWeights({match:async()=>undefined,put:async()=>{throw new DOMException('quota','QuotaExceededError');}},'https://example.test/a.onnx',{fetcher:async()=>{calls++;return new Response('a');}}),/storage/);
  assert.equal(calls,1);
});
test('session restores completed turns and interrupted text prompt',()=>{
  const values=new Map();const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  saveSession(storage,{entries:[['You','hello',''],['Don','hi','']],history:[],draft:'test',inflight:{question:'write a paragraph',phase:'starting'},compact:true});
  const restored=readSession(storage);
  assert.equal(restored.entries[1][1],'hi');assert.equal(restored.inflight.phase,'starting');assert.equal(restored.compact,true);
  values.set(SESSION_KEY,'corrupted');assert.deepEqual(readSession(storage),{});
});

import {fetchModelResponse} from '../model-cache-v9.mjs';
test('a transient network interruption retries once, then succeeds',async()=>{
  let attempts=0;const stages=[];
  const response=await fetchModelResponse('https://example.test/model',{delay:async()=>{},update:e=>stages.push(e.phase),fetcher:async()=>{
    if(++attempts===1)throw new TypeError('Failed to fetch');
    return new Response('model');
  }});
  assert.equal(await response.text(),'model');assert.equal(attempts,2);assert.deepEqual(stages,['retry']);
});
test('denials and rate limits are not retried; a repeated network error is actionable',async()=>{
  for(const code of [403,429]){
    let calls=0;
    await assert.rejects(fetchModelResponse('https://example.test/model',{delay:async()=>{},fetcher:async()=>{
      calls++;return new Response(null,{status:code});
    }}),e=>e.code==='MODEL_NETWORK');
    assert.equal(calls,1);
  }
  let calls=0;
  await assert.rejects(fetchModelResponse('https://example.test/model',{delay:async()=>{},fetcher:async()=>{
    calls++;throw new TypeError('Failed to fetch');
  }}),/could not reach its host/);
  assert.equal(calls,2);
});

test('laptop models are opt-in, pinned and separate by assistant',()=>{
  assert.equal(restoreProfile({},false),'large');
  assert.equal(restoreProfile({},true),'compact');
  assert.match(laptopProfile(false).model,/Qwen2\.5-1\.5B-Instruct$/);
  assert.match(laptopProfile(true).model,/Coder-1\.5B-Instruct$/);
  for(const coding of [false,true])assert.match(laptopProfile(coding).revision,/^[a-f0-9]{40}$/);
  const saved=readSession({getItem:()=>JSON.stringify({profileChoice:'enhanced'})});
  assert.equal(restoreProfile(saved,false),'enhanced');
  for(const phase of ['starting','writing','download','checking']){
    assert.equal(restoreProfile({...saved,inflight:{phase}},false),'large');
  }
});
