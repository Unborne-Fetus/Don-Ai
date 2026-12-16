import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,expressionFromPrompt,classify,FILE_LIMIT,snippets} from '../core.mjs';
import {equationAnswer} from '../equations.mjs';
import {practicalMath} from '../practical-math.mjs';
import {writingIntent,resolveTopic} from '../spelling-v9.mjs';
import {completeParagraph} from '../reply-guard.mjs';

test('1,024 seeded arithmetic and algebra cases agree with exact construction',()=>{
  let seed=42;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%37)-18;
  for(let i=0;i<512;i++){
    const a=rng(),b=rng(),c=rng(),d=rng()||1;
    assert.ok(Math.abs(calculate('('+a+'+'+b+')*'+c+'/'+d)-(a+b)*c/d)<1e-9);
    const x=rng();
    assert.equal(equationAnswer(d+'x+('+b+')='+(d*x+b)),'x = '+x);
  }
});
test('everyday math goes to exact rules, not to a model trying to guess',()=>{
  for(const [q,a] of [
    ['what is 15% of 80?','12'],['What is 7 times 9?','63'],['20% off $45','$36.00'],
    ['split $24 among 6 people','$4.00 each.'],['what is the square root of 81?','9'],
    ['How many seconds are in 3 minutes?','180 seconds'],['2 km in m','2000 meters'],
    ['increase 80 by 15%','92'],['split $10 between 3 people','$3.33 each (rounded to the nearest cent).'],
    ['convert 2 hours to kg','Those units measure different things.'],
    ["what's 0.5% of $1,200?",'$6.00'],
  ]) assert.equal(practicalMath(q),a,q);
  assert.equal(equationAnswer('What is x if 2x+3=11?'),'x = 4');
  for(const q of ['The percent of voters changes every time','Write about 8 times the distance','a healthy split between work and play','convert 2 months to days'])assert.equal(practicalMath(q),null,q);
  assert.equal(expressionFromPrompt('1..5 cats'),null);
});
test('typos preserve unknown names, file size limits, and contextual excerpts',()=>{
  const r=writingIntent('Wright me a pargruph abot pissa');
  assert.equal(resolveTopic('Pisa',r).topic,'Pisa');
  assert.equal(writingIntent('rite a paragraph abotu Jamie’s pottery').topic,'Jamie’s pottery');
  for(const name of ['a.pdf','b.docx','c.png','d.csv']){
    assert.doesNotThrow(()=>classify({name,size:FILE_LIMIT-1}));
    assert.throws(()=>classify({name,size:FILE_LIMIT}),/20 MB/);
  }
  const refs=snippets([{name:'demo.txt',kind:'text',text:'noise '.repeat(5000)+'Finding: juniper verification code 9164.'}], 'What is the juniper verification code?');
  assert.match(refs[0].excerpt,/9164/);assert.equal(refs[0].partial,true);
  assert.equal(completeParagraph('The beam transfers weight to the supports. It usually does this until the'),'The beam transfers weight to the supports.');
});

import {formalRewrite} from '../writing-tools.mjs';
import {explanationIntent,groundedParagraph} from '../topic-notes.mjs';
test('writing improvements cover distinct unseen stress subjects and preserve the author’s facts',()=>{
  assert.equal(formalRewrite('Rewrite this as one formal paragraph without adding facts: The build passed.\nThe Android save wasn’t tested.'),'The build passed. The Android save was not tested.');
  assert.equal(formalRewrite('Rewrite formally without adding facts: The second build reached 80%, but didn’t finish.') ,'The second build reached 80%, but did not finish.');
  assert.equal(formalRewrite('Write a story about an imaginary bridge.'),null);
  assert.match(groundedParagraph(explanationIntent('Write one short paragraph explaining how bridges carry loads.'),true),/foundations/);
  assert.match(groundedParagraph(explanationIntent('Write a short paragraph about why leaves change color in autumn.'),true),/chlorophyll/);
  assert.match(groundedParagraph(explanationIntent('Why does iron rust?'),true),/oxygen/);
});

import {thankYouText} from '../writing-tools.mjs';
test('short thanks preserve the stated help rather than inventing names or events',()=>{
  assert.equal(thankYouText('Write one short text thanking a friend who helped me move.'),'Thanks for helping me move. It made a big difference!');
  assert.equal(thankYouText('Draft a thank-you message to my neighbors who helped us carry boxes.'),'Thanks for helping us carry boxes. It made a big difference!');
  assert.equal(thankYouText('Write a short text asking a friend to help me move.'),null);
});

import {expressionWithVariable} from '../equations.mjs';
import {corruptOutput,screenReply} from '../reply-guard.mjs';
test('a symbolic logarithm does not reach the model or assume a variable value',()=>{
  const answer='2x + 1.386294 (approximately). A value for x is needed to get a number.';
  assert.equal(expressionWithVariable('2x + ln4'),answer);
  assert.equal(expressionWithVariable('2x + ln(4)'),answer);
  assert.equal(expressionWithVariable('ln(4)'),'1.386294 (approximately).');
  assert.match(expressionWithVariable('ln(0)'),/positive/);
  assert.equal(expressionWithVariable('7 times 8'),null);
  assert.equal(expressionWithVariable('chapter 4'),null);
});
test('broken decoder text is rejected without treating legitimate translations as broken',()=>{
  const garbage='OrdinalMUX 文物受访者 automát �� Bitset العربية invalid цій engine 乱码 Virtual';
  assert.equal(screenReply('Write a short paragraph about rain.',garbage),null);
  assert.equal(corruptOutput('Write one sentence about rain.','Rain forms when droplets grow heavy.'),false);
  assert.equal(corruptOutput('Translate this to Japanese.','今日は雨が降っています。'),false);
});
