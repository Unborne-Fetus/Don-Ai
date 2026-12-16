import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writingIntent,resolveTopic,spellingDistance} from '../spelling.mjs';
import {screenReply} from '../reply-guard.mjs';
test('normalizes misspelled writing commands while asking about the ambiguous screenshot topic',()=>{
  const req=writingIntent('Wright me a pargruph abot pissa');
  assert.equal(req.question,'Did you mean pizza or Pisa, the city?');
  assert.equal(resolveTopic('I meant pizza',req).prompt,'Write a paragraph about pizza.');
  assert.equal(resolveTopic('Pisa',req).prompt,'Write a paragraph about Pisa.');
  assert.equal(resolveTopic('Toronto',req),null);
});
test('handles other spelling errors without rewriting unfamiliar names or ordinary chat',()=>{
  assert.equal(writingIntent('Wriet a pargraph abotu oceAn').prompt,'Write a paragraph about ocean.');
  assert.equal(writingIntent('Draft a short email about Zainab’s promotion').prompt,'Write a short email about Zainab’s promotion.');
  for(const s of ['N','hi','solve x = 2','Wright brothers'])assert.equal(writingIntent(s),null);
  assert.equal(spellingDistance('wriet','write'),1);
});
test('an unrelated refusal or story cannot pass as the specified pizza paragraph',()=>{
  assert.equal(screenReply('Write a paragraph about pizza.','No thanks. I have to finish my essay.','pizza'),null);
  assert.equal(screenReply('Write a paragraph about pizza.','The forest is quiet under grey skies.','pizza'),null);
  assert.equal(screenReply('Write a paragraph about pizza.','Pizza has a crisp crust and a warm layer of melted cheese.','pizza'),'Pizza has a crisp crust and a warm layer of melted cheese.');
});

test('speech homophones are accepted in a writing request, not globally',()=>{
  for(const word of ['Right','Rite','Wright','Writ']){
    const r=writingIntent(word+' a paragraph about pizza');
    assert.equal(r.prompt,'Write a paragraph about pizza.');
    assert.equal(r.topic,'pizza');
  }
  assert.equal(writingIntent('right a wrong'),null);
  assert.equal(writingIntent('right angle'),null);
});
