import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clarifyFragment,compactContext,screenReply} from '../reply-guard.mjs';
test('a stray letter asks instead of triggering an invented conversation',()=>{
  assert.equal(clarifyFragment('N'),'What did you mean by “N”?');
  assert.equal(clarifyFragment('x?'),'What did you mean by “x”?');
  assert.equal(clarifyFragment('5'),null);
  for(const s of ['x = 34*8-7','write a paragraph about birds','Hi','yes'])assert.equal(clarifyFragment(s),null);
});
test('compact mode does not see old replies on a fresh topic',()=>{
  const history=[{role:'user',content:'Talk about rain'},{role:'assistant',content:'Rain is falling.'}];
  assert.deepEqual(compactContext('Write a text thanking a friend for helping me move.',history),[]);
  assert.deepEqual(compactContext('Can you make it shorter?',history),history);
  assert.deepEqual(compactContext('and what about rainbows?',history),history);
  assert.deepEqual(compactContext('Make a paragraph about frogs',history),[]);
});
test('unasked stage cues, invented signatures and loops do not become replies',()=>{
  assert.equal(screenReply('What happened?','“I can see that.”\n\n(smiling)'),null);
  assert.equal(screenReply('N','The reader now knows who to trust. The author then asks, “Sincerely, Mr. Johnson”.'),null);
  assert.equal(screenReply('Write a thank-you text.','I appreciate it!\n\nBest,\nEthan'),null);
  assert.equal(screenReply('Hey','I am a computer and I cannot answer questions.'),null);
  assert.equal(screenReply('Write a text.','One two three four five one two three four five one two three four five.'),null);
  const script='(smiling)\nThanks for coming.';
  assert.equal(screenReply('Write a screenplay with stage directions.',script),script);
  const small='Thanks for helping me move. I couldn’t have done it without you!';
  assert.equal(screenReply('Write a thank-you text.',small),small);
});

import {replyVoice} from '../reply-guard.mjs';
test('paragraphs default to a formal, impersonal voice while chats stay casual',()=>{
  assert.match(replyVoice('Write a paragraph about pizza.','paragraph').instruction,/formal, impersonal/);
  assert.equal(replyVoice('Write a paragraph explaining rain.').formal,true);
  assert.equal(replyVoice('Write an informal paragraph about my day.').formal,false);
  assert.equal(replyVoice('How is your day?').formal,false);
  assert.equal(screenReply('Write a paragraph about pizza.','I think pizza is nice.','pizza',true),null);
  const formal='Pizza consists of a baked crust topped with sauce, cheese, or other ingredients.';
  assert.equal(screenReply('Write a paragraph about pizza.',formal,'pizza',true),formal);
});

import {completeParagraph} from '../reply-guard.mjs';
test('a paragraph never publishes the incomplete trailing clause',()=>{
  assert.equal(completeParagraph('The canyon was shaped by erosion. Sediment moved downstream. The explanation continues when'), 'The canyon was shaped by erosion. Sediment moved downstream.');
  assert.equal(completeParagraph('Water evaporates when'), '');
  assert.equal(completeParagraph('The atmosphere scatters shorter wavelengths.\n\nThe model began a second paragraph'), 'The atmosphere scatters shorter wavelengths.');
});

test('dependent questions keep the latest exchange, fresh source starts clean',()=>{
  const pair=[{role:'user',content:'Sort a list'},{role:'assistant',content:'Use sorted(items).'}];
  for(const q of ['Why does that work?', 'Can you optimize it?', 'Add unit tests', 'Now in JavaScript'])
    assert.deepEqual(compactContext(q,pair),pair);
  for(const q of ['What is a closure?', 'Explain this\n```js\nx()\n```','New topic: why does it rain?'])
    assert.deepEqual(compactContext(q,pair),[]);
});
test('repeated code is permitted without disabling prose loop detection',()=>{
  const loop='one two three four five '.repeat(3);
  const code='```js\n'+('const x = foo(bar, baz);\n').replace('const x = ','result[i++] = ').repeat(3)+'```';
  assert.equal(screenReply('write code',code,null,false,true),code);
  assert.equal(screenReply('write code',loop,null,false,true),null);
});
