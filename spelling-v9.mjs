const topics=['pizza','Pisa','pasta','ocean','beach','dinosaurs','dinosaur','rain','rainbow','weather','mountains','mountain','desert','forest','space','planets','planet','Saturn','Mars','Earth','moon','volcano','volcanoes','butterfly','photosynthesis','bicycle','baseball','basketball','soccer','robot','robots','penguin','penguins','octopus','octopuses','dolphin','dolphins','dog','dogs','cat','cats','music','guitar','school','gardening','poetry','history','bread','sandwich','chocolate','science','summer','winter','spring','autumn','California','Seattle','Chicago','London','Paris','Rome','Italy','Japan'];
const starts=['write','draft','compose','create','give'];
const formats=['paragraph','sentence','story','poem','email','text','summary'];
const relation=['about','on'];
const names={pisa:'Pisa, the city'};

export function spellingDistance(a,b) {
  const d=Array.from({length:a.length+1},(_,i)=>[i]);
  for(let j=0;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!==b[j-1]));
    if(i>1&&j>1&&a[i-2]===b[j-1]&&a[i-1]===b[j-2])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[a.length][b.length];
}
function command(word,options) {
  const t=word.toLowerCase();
  if(options.includes(t))return t;
  if(['wright','right','rite','writ'].includes(t)&&options.includes('write'))return 'write';
  const candidates=options.map(w=>[w,spellingDistance(t,w)]).filter(([w,n])=>w.length>=4&&n<=(w.length>=8?2:1)).sort((a,b)=>a[1]-b[1]);
  return candidates.length&&candidates[0][1]!==candidates[1]?.[1]?candidates[0][0]:null;
}
function full(format,length,topic){
  const descriptor=(length?length+' ':'')+format;
  const article=/^[aeiou]/i.test(descriptor)?'an':'a';
  return {prompt:'Write '+article+' '+descriptor+' about '+topic+'.',topic,format,length};
}
export function writingIntent(prompt) {
  const m=prompt.trim().match(/^(?:please\s+)?([\p{L}]+)\s+(?:(?:me|us)\s+)?(?:(?:a|an|one)\s+)?(?:(short|brief|long)\s+)?([\p{L}]+)\s+([\p{L}]+)\s+([\s\S]+)$/iu);
  if(!m)return null;
  const [,verb,length,shape,link,raw]=m;
  if(!command(verb,starts)||!command(shape,formats)||!command(link,relation))return null;
  const format=command(shape,formats), topic=raw.trim().replace(/[.!?]+$/,'');
  if(!topic)return null;
  const first=topic.toLowerCase(), exact=topics.find(t=>t.toLowerCase()===first);
  if(exact)return full(format,length?.toLowerCase(),exact);
  if(/^[a-z]{4,15}$/.test(topic)){
    const sound=s=>s.replace(/z/g,'s');
    const matches=topics.map(t=>[t,Math.min(spellingDistance(first,t.toLowerCase()),spellingDistance(sound(first),sound(t.toLowerCase())))])
      .filter(([,dist])=>dist<=2).sort((a,b)=>a[1]-b[1]);
    const close=matches.filter(([,d])=>d<=1);
    const near=close.length?close:matches.filter(([t])=>topic.length>=5&&t[0].toLowerCase()===first[0]);
    if(near.length===1&&near[0][1]<=1)return full(format,length?.toLowerCase(),near[0][0]);
    if(near.length===2 && near[0][1]<=1){
      const choices=near.map(([t])=>t).sort((a,b)=>(a!==a.toLowerCase())-(b!==b.toLowerCase()));
      const phrased=choices.map(t=>names[t.toLowerCase()]??t);
      return {choices,format,length:length?.toLowerCase(),question:'Did you mean '+phrased.join(' or ')+'?'};
    }
  }
  return full(format,length?.toLowerCase(),topic);
}
export function resolveTopic(input,request){
  const value=input.trim().toLowerCase().replace(/^(?:i meant|i mean|yes,?)\s+/,'').replace(/[.!?]+$/,'');
  const topic=request?.choices?.find(t=>t.toLowerCase()===value||((value==='the city'||value==='city')&&t.toLowerCase()==='pisa'));
  return topic?full(request.format,request.length,topic):null;
}
