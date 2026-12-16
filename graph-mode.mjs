import {graphInput,mathNumber,functionAnswer} from './graph-calc.mjs';
import {wordMath} from './word-math.mjs';
import {practicalMath} from './practical-math.mjs';
import {equationAnswer,expressionWithVariable} from './equations.mjs?v=13';
import {expressionFromPrompt,calculate} from './core.mjs?v=6';
const colors=['#79ccff','#ff9f9f','#75dfb2','#dfadff','#ffd48a','#95ffd9'];
const ns='http://www.w3.org/2000/svg';
const make=(tag,attrs,content)=>{
  const node=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  if(content)node.textContent=content;
  return node;
};

export function mountGraph(){
  const $=id=>document.getElementById(id);
  const menu=$('math-open'),panel=$('math-dialog'),rows=$('graph-expression'),graph=$('graph-canvas'),
    report=$('graph-result'),angles=$('graph-angle'),sample=$('graph-x'),word=$('graph-word'),wa=$('graph-word-result');
  if(!menu||!panel)return;
  let cx=0,cy=0,scale=38,raf=0,drag=null;
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(panel.open)render();});};
  function render(){
    const {width:w,height:h}=graph.getBoundingClientRect();
    if(!w||!h)return;
    graph.setAttribute('viewBox','0 0 '+w+' '+h);
    const sx=x=>(x-cx)*scale+w/2,sy=y=>h/2-(y-cy)*scale;
    const lo=cx-w/(2*scale),hi=cx+w/(2*scale),bottom=cy-h/(2*scale),top=cy+h/(2*scale);
    let step=10**Math.floor(Math.log10(57/scale));
    while(step*scale<32)step*=2;
    const plot=document.createDocumentFragment();
    const xAxis=sy(0),yAxis=sx(0);
    const axisText=(x,y,label)=>plot.append(make('text',{x,y,fill:'#a7b6c8','font-size':11},label));
    for(let k=Math.ceil(lo/step);k<=Math.floor(hi/step);k++){
      const x=sx(k*step);
      plot.append(make('line',{x1:x,x2:x,y1:0,y2:h,stroke:k===0?'#657f96':'#233343'}));
      if(k!==0&&x>7&&x<w-24)axisText(x+3,Math.max(12,Math.min(h-5,xAxis+14)),mathNumber(k*step));
    }
    for(let k=Math.ceil(bottom/step);k<=Math.floor(top/step);k++){
      const y=sy(k*step);
      plot.append(make('line',{x1:0,x2:w,y1:y,y2:y,stroke:k===0?'#657f96':'#233343'}));
      if(k!==0&&y>10&&y<h-4)axisText(Math.max(3,Math.min(w-35,yAxis+4)),y-3,mathNumber(k*step));
    }
    const summaries=[];
    const rawX=sample.value.trim();
    const sampling=rawX===''?null:Number(rawX);
    rows.value.split('\n').slice(0,6).forEach((line,index)=>{
      if(!line.trim())return;
      const color=colors[index];
      let message;
      try{
        const f=graphInput(line,{degrees:angles.value==='deg'});
        if(!f.isCurve){
          const n=f.evaluate(0);
          message=Number.isFinite(n)?'= '+mathNumber(n):'Undefined in the real numbers.';
        }else{
          const count=Math.min(1800,Math.ceil(w*1.6));
          let d='',prior=null;
          for(let i=0;i<=count;i++){
            const px=w*i/count;
            const x=lo+(hi-lo)*i/count,y=sy(f.evaluate(x));
            if(!Number.isFinite(y)||Math.abs(y)>h*5){prior=null;continue;}
            // Break large screen jumps rather than connecting across an asymptote.
            d+=(prior!==null&&Math.abs(y-prior)<h*.48?'L':'M')+px.toFixed(2)+' '+y.toFixed(2);
            prior=y;
          }
          plot.append(make('path',{d,stroke:color,'stroke-width':2.2,fill:'none','data-curve':index}));
          if(sampling===null)message='Plotted';
          else if(!Number.isFinite(sampling))message='Enter a number for x.';
          else{
            const n=f.evaluate(sampling);
            message=Number.isFinite(n)?f.label+' = '+mathNumber(n)+' at x = '+mathNumber(sampling):'Undefined at x = '+mathNumber(sampling)+'.';
            if(Number.isFinite(n)&&sx(sampling)>=0&&sx(sampling)<=w&&sy(n)>=0&&sy(n)<=h)
              plot.append(make('circle',{cx:sx(sampling),cy:sy(n),r:4,fill:color}));
          }
        }
      }catch(e){message=e.message;}
      const li=document.createElement('li');
      li.style.setProperty('--series',color);
      li.textContent=line.trim()+'  →  '+message;
      summaries.push(li);
    });
    graph.replaceChildren(plot);
    report.replaceChildren(...summaries);
    $('graph-range').textContent='x: '+mathNumber(lo)+' to '+mathNumber(hi)+' · y: '+mathNumber(bottom)+' to '+mathNumber(top);
  }
  const zoom=(f)=>{scale=Math.max(4,Math.min(380,scale*f));schedule();};
  menu.addEventListener('click',()=>{panel.showModal();schedule();});
  $('math-close').addEventListener('click',()=>panel.close());
  $('graph-reset').addEventListener('click',()=>{cx=cy=0;scale=38;schedule();});
  $('graph-in').addEventListener('click',()=>zoom(1.35));
  $('graph-out').addEventListener('click',()=>zoom(1/1.35));
  [rows,sample,angles].forEach(e=>e.addEventListener('input',schedule));
  panel.querySelectorAll('[data-graph-key]').forEach(button=>button.addEventListener('click',()=>{
    const at=rows.selectionStart,key=button.dataset.graphKey;
    rows.setRangeText(key,at,rows.selectionEnd,'end');rows.focus();
    if(key.endsWith('()'))rows.setSelectionRange(at+key.length-1,at+key.length-1);
    schedule();
  }));
  panel.querySelectorAll('[data-graph-example]').forEach(button=>button.addEventListener('click',()=>{
    rows.value=button.dataset.graphExample.replaceAll('|','\n');schedule();
  }));
  graph.addEventListener('pointerdown',e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};graph.setPointerCapture(e.pointerId);});
  graph.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;cx-=(e.clientX-drag.x)/scale;cy+=(e.clientY-drag.y)/scale;drag={id:e.pointerId,x:e.clientX,y:e.clientY};schedule();});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])graph.addEventListener(event,()=>{drag=null;});
  graph.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.15:1/1.15);},{passive:false});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(schedule).observe(graph);
  else window.addEventListener('resize',schedule);
  $('graph-word-submit').addEventListener('click',()=>{
    if(!word.value.trim()){wa.textContent='Enter a word problem first.';return;}
    try{
      const question=word.value.trim();
      const arithmetic=expressionFromPrompt(question);
      wa.textContent=wordMath(question)??functionAnswer(question)??practicalMath(question)??equationAnswer(question)??expressionWithVariable(question)??
        (arithmetic?String(calculate(arithmetic)):'I can’t do that.');
    }catch(e){wa.textContent=e.message;}
  });
}
