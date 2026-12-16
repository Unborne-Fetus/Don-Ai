import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equationAnswer } from '../equations.mjs';
import { explanationIntent, groundedParagraph } from '../topic-notes.mjs';
import { screenReply } from '../reply-guard.mjs';
test('reported fourth-power equation is normalized and solved with both real roots',()=>{
 const want='x^4 = 3. x = ±⁴√3 ≈ ±1.31607401295.';
 for(const q of ['Solve for x\nx(^4)+4-2= 5','x^4+2=5','x⁴+2=5','x^(4)+2=5','2x^4+1=x^4+4'])assert.equal(equationAnswer(q),want,q);
 assert.match(equationAnswer('x^4=-3'),/No real solution/);
 assert.match(equationAnswer('y^3=-27'),/y = -3\.$/);
 assert.equal(equationAnswer('x^8=0'),'x = 0');
 assert.match(equationAnswer('x^2^2=16'),/linear equations/);
 assert.match(equationAnswer('x^4+x^2=16'),/linear equations/);
 for(let n=2;n<=8;n++){
  for(let k=1;k<=8;k++){
   for(let x=1;x<=5;x++){
    const result=equationAnswer(k+'x^'+n+'+7='+((k-1)*x**n+7)+'+x^'+n);
    if(k===1)assert.match(result,/Any real/);
    else assert.ok(result.endsWith('x = '+(n%2?'':'±')+x+'.'),result);
   }
  }
 }
});
test('reflex explanations generalize and do not misclassify questions about cooking',()=>{
 for(const q of [
  'Write a short paragraph explaining why we take our hand away from a hot stove',
  'Write a brief paragraph that explains why people pull their hands back from a hot pan.',
  'What is the withdrawal reflex?',
  'How does the flexor reflex work?',
 ])assert.match(groundedParagraph(explanationIntent(q),true),/automatic withdrawal reflex.*spinal cord.*conscious awareness/);
 assert.equal(explanationIntent('Why does the stove take so long to heat up?'),null);
 assert.match(groundedParagraph(explanationIntent('Write a short paragraph explaining why a compound pulley helps lift loads.'),true),/supporting rope segments/);
});
test('unrequested roleplay or personal voice is not shown in formal drafts',()=>{
 assert.equal(screenReply('solve','“Yes, please do.” I look at you... “What is it?”'),null);
 assert.equal(screenReply('write a paragraph','The fire is hot. You might notice smoke.',null,true),null);
 assert.ok(screenReply('write a dialogue','“Yes, please do.” I look at you... “What is it?”'));
});
