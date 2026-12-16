import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,expressionFromPrompt,classify,snippets,clip,FILE_LIMIT,quickReply} from '../core.mjs';
test('calculator respects order, grouping, negative exponents and associativity',()=>{
  for(const [s,n] of [['(18+6)/4',6],['2+8*3',26],['-2^2',-4],['2^-2',.25],['2^3^2',512],['0.1+0.2',.3]])assert.equal(calculate(s),n);
  for(const s of ['1/0','2+','2x','(6+4','1..2','1e3']) assert.throws(()=>calculate(s));
});
test('only explicit arithmetic is sent to calculator',()=>{
  assert.equal(expressionFromPrompt('What is (8 × 2) ÷ 4?'),'(8 * 2) / 4');
  assert.equal(expressionFromPrompt('Write 2 paragraphs.'),null);
});
test('strictly under 20 MB, independent of type hint',()=>{
  for(const [name,type] of [['shot.PNG','image'],['doc.pdf','pdf'],['doc.docx','docx'],['src.py','text']]){
    assert.equal(classify({name,size:FILE_LIMIT-1}),type);
    assert.throws(()=>classify({name,size:FILE_LIMIT}),/20 MB/);
  }
  assert.throws(()=>classify({name:'nope.exe',size:200}),/Unsupported/);
  assert.throws(()=>clip('   '),/No readable text/);
});
test('relevant excerpts survive from late in a long document',()=>{
  const text='Neutral filler '.repeat(900)+'  Chapter: Umbra, code 8231. '.repeat(30);
  const [r]=snippets([{name:'sample.txt',kind:'text',text}], 'What is the Umbra code?',1800);
  assert.match(r.excerpt,/8231/);assert.equal(r.partial,true);assert.ok(r.excerpt.length<=1800);
});

test('quick greetings and identity replies do not intercept real questions',()=>{
  assert.equal(quickReply(' Yo! '),'Yo! What can I help with?');
  assert.equal(quickReply('HEY, DON'),'Hey! What can I help with?');
  assert.match(quickReply("What's your name?"),/I’m Don/);
  assert.equal(quickReply('thanks don.'),'Anytime!');
  for(const prompt of ['yo write a paragraph','who are you talking about?','hi 7*5','show me yo'])assert.equal(quickReply(prompt),null);
});
