import {calculate} from './core.mjs';

// Normalize instructions, not arbitrary prose. The expression parser still
// validates everything left over before calculating.
export function mathPromptText(prompt) {
  return prompt.trim().replace(/[.?!]+\s*$/, '')
    .replace(/^(?:(?:could|can|would) you\s+)?(?:please\s+)?(?:what is|simplify|evaluate|calculate|compute|work out)\s*:?\s+/i,'')
    .replace(/(?:\s*[,;:]\s*|\s+)(?:please\s+)?(?:simplify|evaluate|calculate|compute)(?:\s+(?:it|this|that))?(?:\s+please)?$/i,'')
    .trim();
}

// Each expression is a*x+b. Only a single variable and linear operations
// are accepted. No text from the user is executed as JavaScript.
function linear(side,variable){
  const raw=side.match(/ln(?=\s*[\d(.-])|(?:\d+(?:\.\d*)?|\.\d+)|[A-Za-z()+*/^%-]|[^\s]/g)??[];
  const src=[];
  const number=s=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s??'');
  const supports=s=>Boolean(variable)&&s===variable;
  for(const t of raw){
    const previous=src.at(-1);
    if(((number(previous)||previous===')'||supports(previous))&&(t==='('||t==='ln'||supports(t)))||
       ((previous===')'||supports(previous))&&number(t)))src.push('*');
    src.push(t);
  }
  const precedence={'+':1,'-':1,'*':2,'/':2,'%':2,'^':4};
  let i=0;
  const finite=(a,b)=>{
    if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('This equation is undefined or too large.');
    return [a,b];
  };
  function expression(min){
    const token=src[i++];
    let left;
    if(token==='('){
      left=expression(0);
      if(src[i++]!==')')throw Error('Check the parentheses.');
    }else if(token==='-'||token==='+'){
      const [a,b]=expression(3),n=token==='-'?-1:1;
      left=[n*a,n*b];
    }else if(token==='ln'){
      let arg;
      if(src[i]==='('){
        i++;arg=expression(0);
        if(src[i++]!==')')throw Error('Check the parentheses.');
      }else arg=expression(5);
      if(arg[0])throw Error('A value is needed for the variable inside the logarithm.');
      if(arg[1]<=0)throw Error('The natural logarithm requires a positive input.');
      left=finite(0,Math.log(arg[1]));
    }else if(supports(token))left=[1,0];
    else if(number(token))left=finite(0,Number(token));
    else throw Error('Check the equation.');
    while(Object.hasOwn(precedence,src[i])&&precedence[src[i]]>=min){
      const op=src[i++];
      const [a,b]=left,[c,d]=expression(precedence[op]+(op==='^'?0:1));
      switch(op){
        case '+':left=finite(a+c,b+d);break;
        case '-':left=finite(a-c,b-d);break;
        case '*':
          if(a&&c)throw Error('I can solve single-variable linear equations, not nonlinear ones.');
          left=finite(a*d+b*c,b*d);break;
        case '/':
          if(c)throw Error('I can solve linear equations, not variables in denominators.');
          if(!d)throw Error('Division by zero is undefined.');
          left=finite(a/d,b/d);break;
        case '%':
          if(a||c)throw Error('I can calculate remainders only for numbers.');
          left=finite(0,b%d);break;
        case '^':
          if(c||a&&(d!==0&&d!==1))throw Error('I can solve linear equations, not variable powers.');
          left=a&&d===1?left:finite(0,b**d);break;
      }
    }
    return left;
  }
  const result=expression(0);
  if(i!==src.length)throw Error('Check the equation.');
  return result;
}

const nearly=(a,b)=>a===b||Math.abs(a-b)<=Number.EPSILON*8*Math.max(Math.abs(a),Math.abs(b));

function powerNotation(input) {
  const superscript='⁰¹²³⁴⁵⁶⁷⁸⁹';
  return input
    .replace(/([a-z])\s*\(\s*\^\s*(\d+)\s*\)/gi,'$1^$2')
    .replace(/([a-z])\s*\^\s*\(\s*(\d+)\s*\)/gi,'$1^$2')
    .replace(/([a-z])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/gi,(_,v,n)=>v+'^'+[...n].map(c=>superscript.indexOf(c)).join(''));
}

// Solve equations linear in a single power (e.g. 2x^4+1=x^4+4).
// Replace that power by one variable, then use the existing safe parser.
function powerAnswer(parts, variable) {
  if(!variable)return null;
  const pattern=new RegExp(variable+'\\s*\\^\\s*(\\d+)(?![\\d.])(?!\\s*\\^)','g');
  const exponents=parts.flatMap(side=>Array.from(side.matchAll(pattern),m=>Number(m[1])));
  const degree=exponents[0];
  if(!degree||degree<2||degree>100||exponents.some(n=>n!==degree))return null;
  // An unpowered occurrence is a different term, not the same substitution.
  if(parts.some(side=>side.replace(pattern,'').includes(variable)))return null;
  const [a,b]=linear(parts[0].replace(pattern,variable),variable);
  const [c,d]=linear(parts[1].replace(pattern,variable),variable);
  if(nearly(a,c))return nearly(b,d)?'Any real '+variable+' satisfies the equation.':'No real solution.';
  const target=(d-b)/(a-c);
  if(!Number.isFinite(target))return 'The solution is too large to display.';
  if(target===0)return variable+' = 0';
  if(target<0&&degree%2===0)return 'No real solution: an even power cannot be negative.';
  const clean=n=>String(Number(n.toPrecision(12)));
  const root=Math.sign(target)*Math.pow(Math.abs(target),1/degree);
  const value=clean(root);
  const rounded=Math.round(root);
  const exactInteger=Number.isSafeInteger(rounded)&&rounded**degree===target;
  const power=variable+'^'+degree+' = '+clean(target)+'. ';
  const radical=degree===2?'√'+clean(target):degree===3?'∛('+clean(target)+')':degree===4?'⁴√'+clean(target):'the '+degree+'th root of '+clean(target);
  if(degree%2===0)return power+variable+' = ±'+(exactInteger?String(rounded):radical+' ≈ ±'+value)+'.';
  return power+variable+' = '+(exactInteger?String(rounded):radical+' ≈ '+value)+'.';
}

export function equationAnswer(prompt){
  let input=prompt.trim().replace(/[?!]+\s*$/,'');
  const spoken=input.match(/^what\s+is\s+([a-z])\s+(?:if|when)\s+/i);
  if(spoken)input='Solve for '+spoken[1]+': '+input.slice(spoken[0].length);
  const lead=input.match(/^(?:please\s+)?(?:solve(?:\s+for\s+([a-z]))?|find\s+([a-z])|calculate|evaluate)(?:\s*:\s*|\s+)/i);
  const requested=(lead?.[1]??lead?.[2])?.toLowerCase();
  if(lead)input=input.slice(lead[0].length).trim();
  input=powerNotation(input).replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/\*\*/g,'^');
  if(input.length>180||!input.includes('=')||!/^[a-z0-9.\s()+*/^%=-]+$/i.test(input))return null;
  const split=input.toLowerCase().split('=');
  if(split.length!==2||split.some(s=>!s.trim()))return null;
  const assignment=input.match(/^\s*([a-z])\s*=\s*([\d.\s()+*/^%-]+)$/i);
  if(assignment&&(!requested||assignment[1].toLowerCase()===requested)){
    try{return assignment[1]+' = '+calculate(assignment[2]);}
    catch(err){return err.message;}
  }
  const variables=[...new Set(input.toLowerCase().match(/[a-z]/g)??[])];
  if(variables.length>1||(requested&&variables[0]!==requested))return null;
  const variable=variables[0];
  try{
    const powered=powerAnswer(split,variable);
    if(powered!==null)return powered;
    const [a,b]=linear(split[0],variable),[c,d]=linear(split[1],variable);
    if(!variable)return nearly(b,d)?'True. Both sides equal '+b+'.':'False. The sides are '+b+' and '+d+'.';
    const slope=a-c,constant=d-b;
    if(nearly(a,c))return nearly(b,d)?'Any value of '+variable+' satisfies the equation.':'No solution.';
    const root=constant/slope;
    if(!Number.isFinite(root))return 'The solution is too large to display.';
    return variable+' = '+Number(root.toPrecision(14));
  }catch(err){return err.message;}
}


export function expressionWithVariable(prompt){
  let s=prompt.trim().toLowerCase().replace(/[?!]+$/,'')
    .replace(/^(?:simplify|evaluate|calculate)\s*:?\s+/,'')
    .replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  if(!s||s.length>110||s.includes('=')||!/[0-9]/.test(s))return null;
  const isLog=/\bln\s*[\d(.-]|\dln\s*[\d(.-]/i.test(s);
  const remaining=s.replace(/ln(?=\s*[\d(.-])/g,'');
  if(!/^[a-z0-9.\s()+*/^%-]+$/.test(remaining)||/[a-z]{2}/.test(remaining))return null;
  const codes=[...new Set(remaining.match(/[a-z]/g)??[])];
  if(codes.length>1||(!isLog&&!codes.length))return null;
  const variable=codes[0];
  try{
    const [a,b]=linear(s,variable);
    const nice=n=>Number(n.toFixed(6));
    const constant=nice(b);
    if(!variable||!a)return String(constant)+(isLog?' (approximately).':'.');
    const factor=nice(a);
    if(factor===0)return 'A value for '+variable+' is needed to evaluate this expression.';
    const coefficient=factor===1?'':factor===-1?'−':String(factor);
    const simplified=coefficient+variable+(constant>0?' + '+constant:constant<0?' − '+Math.abs(constant):'');
    return simplified+(isLog?' (approximately).':'.')+' A value for '+variable+' is needed to get a number.';
  }catch(e){return e.message;}
}
