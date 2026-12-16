const funcs=Object.freeze({sqrt:Math.sqrt,cbrt:Math.cbrt,abs:Math.abs,exp:Math.exp,
  ln:Math.log,log:Math.log10,log10:Math.log10,log2:Math.log2,
  sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,
  floor:Math.floor,ceil:Math.ceil,round:Math.round});
const constants=Object.freeze({pi:Math.PI,e:Math.E});
const prec={'+':1,'-':1,'*':2,'/':2,'%':2,'^':4};
const number=t=>/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/.test(t??'');
const identifier=t=>/^[a-z]/.test(t??'');
const own=(obj,k)=>Object.hasOwn(obj,k);
export const mathNumber=n=>String(Number(n.toPrecision(12)));

export function compileExpression(input,{variable='x',degrees=false}={}){
  const exp=input.toLowerCase().trim().replace(/(?:π|−|×|·|÷|\*\*|²|³)/g,m=>({'π':'pi','−':'-','×':'*','·':'*','÷':'/','**':'^','²':'^2','³':'^3'}[m]));
  if(!exp||exp.length>240)throw new Error('Enter an expression under 240 characters.');
  const raw=exp.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[+\-*/^%()√∛]|[^\s]/g)??[];
  const tokens=[];
  for(const t of raw){
    const p=tokens.at(-1);
    if((number(p)||p===')'||p===variable||own(constants,p))&&
       (t==='('||identifier(t)||t==='√'||t==='∛'||((p===')'||p===variable||own(constants,p))&&number(t))))tokens.push('*');
    tokens.push(t);
  }
  let i=0,usesX=false;
  const withAngle=(key,n)=>{
    if(!degrees)return funcs[key](n);
    if(/^(sin|cos|tan)$/.test(key))return funcs[key](n*Math.PI/180);
    if(/^(asin|acos|atan)$/.test(key))return funcs[key](n)*180/Math.PI;
    return funcs[key](n);
  };
  function read(min){
    const t=tokens[i++];
    let lhs;
    if(number(t)){const n=Number(t);if(!Number.isFinite(n))throw Error('Number is too large.');lhs=()=>n;}
    else if(t==='+'||t==='-'||t==='√'||t==='∛'){
      const arg=read(t==='√'||t==='∛'?5:3);
      lhs=t==='-'?x=>-arg(x):t==='√'?x=>Math.sqrt(arg(x)):t==='∛'?x=>Math.cbrt(arg(x)):arg;
    }else if(t==='('){
      lhs=read(0);if(tokens[i++]!==')')throw Error('Check the parentheses.');
    }else if(own(funcs,t)){
      if(tokens[i++]!=='(')throw Error('Use parentheses after '+t+', for example '+t+'(4).');
      const arg=read(0);if(tokens[i++]!==')')throw Error('Check the parentheses.');
      lhs=x=>withAngle(t,arg(x));
    }else if(own(constants,t))lhs=()=>constants[t];
    else if(t===variable){usesX=true;lhs=x=>x;}
    else throw Error(t?'I don’t recognize “'+t+'”.':'The expression is incomplete.');
    while(own(prec,tokens[i])&&prec[tokens[i]]>=min){
      const op=tokens[i++],a=lhs,b=read(prec[op]+(op==='^'?0:1));
      if(op==='+')lhs=x=>a(x)+b(x);
      if(op==='-')lhs=x=>a(x)-b(x);
      if(op==='*')lhs=x=>a(x)*b(x);
      if(op==='/')lhs=x=>a(x)/b(x);
      if(op==='%')lhs=x=>a(x)%b(x);
      if(op==='^')lhs=x=>a(x)**b(x);
    }
    return lhs;
  }
  const evaluate=read(0);
  if(i!==tokens.length)throw Error('Check the expression.');
  return {evaluate,usesX};
}
export function graphInput(text,options){
  const input=text.trim();
  const match=input.match(/^(?:y|([a-z][a-z0-9]*)\(\s*x\s*\))\s*=\s*/i);
  const formula=match?input.slice(match[0].length):input;
  const calc=compileExpression(formula,options);
  return {...calc,isCurve:Boolean(match)||calc.usesX,label:match?.[1]||'y'};
}
export function functionAnswer(text){
  const body=text.trim().replace(/[?!]+$/,'').replace(/^(?:what is|please calculate|evaluate|calculate|compute)\s+/i,'')
    .replace(/(?:the\s+)?(square|cube) root of\s+(-?\d+(?:\.\d+)?)(?![\d.])/gi,(_,kind,value)=>(kind.toLowerCase()==='square'?'sqrt':'cbrt')+'('+value+')');
  if(!/(?:√|∛|π|\b(?:sqrt|cbrt|abs|exp|ln|log|log2|log10|sin|cos|tan|asin|acos|atan|floor|ceil|round)\s*\()/i.test(body)||/[=:]/.test(body))return null;
  try{
    const expression=compileExpression(body);
    if(expression.usesX)return null;
    const n=expression.evaluate();
    return Number.isFinite(n)?mathNumber(n):'Undefined in the real numbers.';
  }catch{return null;}
}
