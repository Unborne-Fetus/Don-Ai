const ACTION=/^(?:(?:can|could|would) you\s+|please\s+)*(?:generate|make|create|draw|render|show(?: me)?)\s+(?:(?:me\s+|(?:an?|some)\s+))*(?:(?:16(?:\s*[×x]\s*16)?(?:\s*px|\s*pixel)?|pixel[- ]art)\s+)*(?:sprite|pixel art|image|picture|icon)(?:\s+(?:of|for|showing|depicting))?(?:\s*[:\-]\s*)?(?:\s+|$)/i;
const OUT_OF_SCOPE=/(?:\b(?:photo(?:graph|real(?:istic)?)?|hyperrealistic|realistic|video|animation|high[- ]res(?:olution)?|4k|8k|text logo|edit|modify|upscale)\b|\b(?!16\s*[x×]\s*16\b)\d{2,4}\s*[x×]\s*\d{2,4}\b)/i;
export function spriteIntent(question){
  const s=String(question??'').trim();
  const verb=s.match(ACTION);
  const alternate=s.match(/^(?:(?:please|could you|can you)\s+)*(?:draw|illustrate|paint|sketch)\s+(?:an?\s+)?(.+)$/i);
  const strictUnsupported=/^(?:(?:please|could you|can you)\s+)*(?:generate|create|make|produce|render|draw)\s+(?:(?:me|a|an)\s+)*(?:video|animation|photo(?:graph)?)(?:\s|$)/i.test(s);
  const unsupportedModifier=OUT_OF_SCOPE.test(s)&&/^(?:(?:please|could you|can you|would you)\s+)*(?:generate|create|make|produce|render|draw|edit|upscale|modify)\b[\s\S]{0,100}\b(?:image|picture|photo|photograph|sprite|icon|animation|video|logo)\b/i.test(s);
  if(!verb&&!alternate&&!strictUnsupported&&!unsupportedModifier)return null;
  const caption=(verb?s.slice(verb[0].length):alternate?.[1]??s).trim().replace(/[.!?]+$/,'').trim();
  return { caption, unsupported:strictUnsupported||unsupportedModifier||OUT_OF_SCOPE.test(caption) };
}
let worker, busy=false;
function reset(){worker?.terminate();worker=null;}
export function generateSprite(caption, status=()=>{}, {signal,seed}={}) {
  if(busy)return Promise.reject(Error('A sprite is already being generated.'));
  if(signal?.aborted)return Promise.reject(new DOMException('Stopped.','AbortError'));
  if(!caption||String(caption).length>240)return Promise.reject(Error('Describe a sprite in a short English phrase.'));
  busy=true;
  return new Promise((resolve,reject)=>{
    let timer;
    const failed=err=>{reset();reject(err);};
    const cancel=()=>failed(new DOMException('Stopped.','AbortError'));
    const begin=()=>{
      worker??=new Worker(new URL('./sprite-worker.mjs',import.meta.url),{type:'module'});
      worker.onerror=()=>failed(Error('Don could not start the sprite model on this device.'));
      worker.onmessage=({data})=>{
        if(Number.isInteger(data.done))status('Drawing sprite… '+data.done+'/'+data.total);
        else if(data.error)failed(Error(data.error));
        else if(data.rgba){
          const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;
          const ctx=canvas.getContext('2d');
          if(!ctx){failed(Error('Don could not encode the sprite.'));return;}
          ctx.putImageData(new ImageData(data.rgba,16,16),0,0);
          canvas.toBlob(png=>png?resolve({png,caption,ignored:data.ignored}):failed(Error('Don could not encode the sprite.')),'image/png');
        }
      };
      signal?.addEventListener('abort',cancel,{once:true});
      timer=setTimeout(()=>failed(Error('The sprite model timed out on this device.')),120000);
      status('Preparing the local sprite model…');
      worker.postMessage({caption,seed:Number.isInteger(seed)?seed:crypto.getRandomValues(new Uint32Array(1))[0]});
    };
    const settle=fn=>value=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);fn(value);};
    resolve=settle(resolve);reject=settle(reject);
    try{begin();}catch(e){failed(e);}
  }).finally(()=>{busy=false;});
}
const spriteUrls=new Set();
export function releaseSpritePreviews(){
  for(const url of spriteUrls)URL.revokeObjectURL(url);
  spriteUrls.clear();
}
globalThis.window?.addEventListener?.('pagehide',e=>{if(!e.persisted)releaseSpritePreviews();});
export function spritePreview({png,caption,ignored=[]}){
  const figure=document.createElement('figure'), pic=document.createElement('img'), label=document.createElement('figcaption'), save=document.createElement('a');
  const url=URL.createObjectURL(png);spriteUrls.add(url);
  figure.className='don-sprite';
  figure.style.cssText='margin:.6rem 0 0;display:grid;gap:.45rem;justify-items:start;';
  pic.src=url;pic.alt='Generated pixel-art sprite: '+caption;pic.width=128;pic.height=128;
  pic.style.cssText='image-rendering:pixelated;max-width:100%;height:auto;border-radius:.35rem;background:#242933;';
  label.textContent='16 × 16 AI sprite'+(ignored.length?' · Unrecognized: '+ignored.join(', '):'');
  label.style.fontSize='.79rem';
  save.href=url;save.download='don-sprite.png';save.textContent='Save PNG';save.style.color='inherit';
  figure.append(pic,label,save);
  return figure;
}
