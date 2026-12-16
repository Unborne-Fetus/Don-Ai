import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groundedParagraph} from '../topic-notes.mjs';
import {writingIntent,resolveTopic} from '../spelling.mjs';
import {replyVoice} from '../reply-guard.mjs';
test('ambiguous screenshot typo yields a factual formal paragraph for either choice',()=>{
  const req=writingIntent('Wright me a pargruph abot pissa');
  const a=resolveTopic('pizza',req), b=resolveTopic('Pisa',req);
  assert.match(groundedParagraph(a,replyVoice(a.prompt,a.format).formal),/^Pizza is a baked flatbread/);
  assert.match(groundedParagraph(b,replyVoice(b.prompt,b.format).formal),/^Pisa is a city in Tuscany/);
});
test('reference paragraphs cover distinct topics without hijacking custom writing',()=>{
  assert.match(groundedParagraph(writingIntent('Write a paragraph about the ocean.'),true),/71 percent/);
  assert.match(groundedParagraph(writingIntent('Write a paragraph about dinosaurs.'),true),/Triassic/);
  assert.equal(groundedParagraph(writingIntent('Write a paragraph about Zainab.'),true),null);
  assert.equal(groundedParagraph(writingIntent('Write a long paragraph about pizza.'),true),null);
  assert.equal(groundedParagraph(writingIntent('Write a paragraph about pizza.'),false),null);
});

import {explanationIntent} from '../topic-notes.mjs';
test('the built-in writing example answers the science accurately without a download',()=>{
  for(const q of ['Write a short paragraph explaining why the sky looks blue.','Why does the sky look blue?','Right a paragraph about why the sky is blue']){
    const intent=explanationIntent(q);
    assert.match(groundedParagraph(intent,true),/Rayleigh scattering/);
  }
  assert.equal(explanationIntent('Why is the sky red at sunset?'),null);
});
