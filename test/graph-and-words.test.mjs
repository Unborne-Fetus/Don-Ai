import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileExpression,graphInput,functionAnswer} from '../graph-calc.mjs';
import {wordMath,wordProblemIntent} from '../word-math.mjs';
const calc=(s,x,o)=>compileExpression(s,o).evaluate(x);
test('graph math has standard precedence, safe functions, constants, and correct domains',()=>{
  for(const [s,n] of [['-2^2',-4],['2^3^2',512],['2(3+2)',10],['sqrt(81)+∛(-27)',6],['√49',7],['3²+2³',17],['(2)3',6],['abs(-8)',8],['sin(π/2)',1],['log(1000)',3],['ln(e)',1],['1e-3*2000',2]])assert.equal(calc(s),n,s);
  assert.ok(Math.abs(calc('sin(30)',0,{degrees:true})-.5)<1e-14);
  assert.ok(Number.isNaN(calc('sqrt(-1)')));
  assert.ok(!Number.isFinite(calc('1/(x-1)',1)));
  assert.equal(graphInput('f(x)=sqrt(x)').evaluate(9),3);
  assert.equal(graphInput('y=2').isCurve,true);
  assert.equal(graphInput('2').isCurve,false);
  for(const x of ['2 3','alert(1)','document.cookie','2<script>',"x; prompt('test')","constructor(5)"])assert.throws(()=>compileExpression(x));
  assert.equal(functionAnswer('What is the square root of 49?'),'7');
  assert.equal(functionAnswer('sin(pi / 2)'),'1');
  assert.equal(functionAnswer('Why is sqrt(49) seven?'),null);
});
test('word math handles count changes, grouping and unit conversion without guessing',()=>{
  const owner='If john has 5 apple and he eats 3, how many does he have';
  assert.ok(wordProblemIntent(owner));
  assert.equal(wordMath(owner),'5 − 3 = 2. There are 2 apples left.');
  assert.ok(wordProblemIntent('How many apples would Sara have if one of her four neighbors doubled the amount?'));
  for(const [prompt,re] of [
    ['Maria starts with eight apples, eats two, then buys three, how many apples does she have now?',/8 − 2 \+ 3 = 9/],
    ['John has 5 apples and eats 3. How many does he have left?',/5 − 3 = 2/],
    ['There are 5 boxes with 12 apples each, how many apples are there in total?',/5 × 12 = 60 apples/],
    ['A car travels 60 mph for 30 minutes, how far does it travel?',/30 miles/],
    ['A cyclist rides at 12 km/h for 2 hours, how far does she travel?',/24 kilometers/],
    ['A train travels at 6 m/s for 2 minutes, how far does it go?',/720 meters/],
  ])assert.match(wordMath(prompt)??'',re,prompt);
  for(const p of ['John has 5 apples and eats 3, how many does Maria have?', 'John has 5 apples and eats 3 bananas, how many does he have?', 'John has 5 apples, how many did he start with?', 'John has 5 apples and eats 3, how many oranges does he have?', 'John is not holding 5 apples and eats 3, how many does he have?', 'How many wheels does a bike have?','John has 5 apples and eats 15, how many does he have?'])assert.equal(wordMath(p),null,p);
  for(let n=1;n<=30;n++)for(let m=1;m<=n;m++){
    const out=wordMath('Mina has '+n+' pencils and she loses '+m+', how many does she have left?');
    assert.ok(out?.startsWith(n+' − '+m+' = '+(n-m)+'.'),out);
  }
});
