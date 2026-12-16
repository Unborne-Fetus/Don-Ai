import {calculate} from './core.mjs';

// Each expression is a*x+b. Only a single variable and linear operations
// are accepted. No text from the user is executed as JavaScript.
function linear(side,variable){
  const raw=side.match(/(?:\d+(?:\.\d*)?|\.\d+)|[A-Za-z()+*/^%-]|[^\s]/g)??[];
  const src=[];
  const number=s=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s??'');
  const supports=s=>Boolean(variable)&&s===variable;
  for(const t of raw){
    const previous=src.at(-1);
    if(((number(previous)||previous===')'||supports(previous))&&(t==='('||supports(t)))||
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

export function equationAnswer(prompt){
  let input=prompt.trim().replace(/[?!]+\s*$/,'');
  const lead=input.match(/^(?:please\s+)?(?:solve(?:\s+for\s+([a-z]))?|find\s+([a-z])|calculate|evaluate)(?:\s*:\s*|\s+)/i);
  const requested=(lead?.[1]??lead?.[2])?.toLowerCase();
  if(lead)input=input.slice(lead[0].length).trim();
  input=input.replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/\*\*/g,'^');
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
    const [a,b]=linear(split[0],variable),[c,d]=linear(split[1],variable);
    if(!variable)return nearly(b,d)?'True. Both sides equal '+b+'.':'False. The sides are '+b+' and '+d+'.';
    const slope=a-c,constant=d-b;
    if(nearly(a,c))return nearly(b,d)?'Any value of '+variable+' satisfies the equation.':'No solution.';
    const root=constant/slope;
    if(!Number.isFinite(root))return 'The solution is too large to display.';
    return variable+' = '+Number(root.toPrecision(14));
  }catch(err){return err.message;}
}
