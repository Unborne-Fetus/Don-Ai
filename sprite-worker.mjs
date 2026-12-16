import {makeDonSprite} from './sprite-engine.mjs';
self.onmessage=async({data})=>{
  try {
    const {rgba,ignored}=await makeDonSprite(data.caption,data.seed,(done,total)=>self.postMessage({done,total}));
    self.postMessage({rgba,ignored},[rgba.buffer]);
  } catch(e){self.postMessage({error:e.message||'Don could not create a sprite.'});}
};
