import test from 'node:test';
import assert from 'node:assert/strict';
import {OUT_OF_SCOPE_REPLY, unsupportedAction, instantWriting, writingGeneration} from '../writing-fast.mjs';

test('explicit unavailable external actions are not routed to a writing model',()=>{
  assert.equal(OUT_OF_SCOPE_REPLY,'I can’t do that.');
  for(const s of ['Can you email this to me?','Please book me a flight.','Post this on Instagram',
    'Check my calendar','What is the weather right now?', 'What’s the weather right now?','Show me the latest headlines','Browse the web for airlines', 'Email this to Jordan Lee', 'Play me a song', 'What is the weather in Seattle?']){
    assert.ok(unsupportedAction(s),s);
  }
  for(const s of ['Write an email to me about the game','How do I book a flight?',
    'Explain how weather forecasts work','Write a news report about rainfall',
    'Email etiquette for an internship','How do I upload this on YouTube?','Create an image of a tree',
    'Format this into bullet points: Email my teacher.']){
    assert.equal(unsupportedAction(s),false,s);
  }
});

test('instant writing preserves supplied details and handles plain text without a model',()=>{
  assert.equal(instantWriting('Proofread this: Teh game is seperate !'),'The game is separate!');
  assert.equal(instantWriting('Fix only the typos: I recieved the letter that said “teh vite”.'), 'I received the letter that said “teh vite”.');
  assert.equal(instantWriting('Proofread this: https://example.org/teh is @teh.'),'No clear typos found.');
  assert.equal(instantWriting('Format this into bullet points: The office opens at 9 a.m. The bank opens at noon.'),
    '• The office opens at 9 a.m.\n• The bank opens at noon.');
  assert.equal(instantWriting('Count the words: It’s a one-time event.'),'4 words.');
  assert.equal(instantWriting('Convert this to uppercase: Two cats stay.'),'TWO CATS STAY.');
  assert.equal(instantWriting('Fix the extra spacing:  First    line.\n  Second line.'),'First line.\nSecond line.');
  assert.equal(instantWriting('Write a paragraph about San Bernardino.'),null);
  assert.equal(instantWriting('Proofread this and change the point of view: He arrived.'),null);
});

test('decode limits save tokens on explicit short writing without lowering long paragraph budget',()=>{
  const short=writingGeneration('Write a short paragraph about bridges',{paragraph:true,compact:true});
  const long=writingGeneration('Write a detailed 120 words paragraph about bridges',{paragraph:true,compact:true});
  assert.ok(short.max_new_tokens<long.max_new_tokens);
  assert.match(short.instruction,/complete sentences/);
  assert.equal(long.instruction,'');
  assert.equal(writingGeneration('Tell me about bridges',{compact:false}).max_new_tokens,192);
  assert.ok(writingGeneration('Write one sentence about bridges',{compact:true}).max_new_tokens<=112);
});

test('short thank-you drafts stay grounded in the supplied recipient and reason',()=>{
  assert.equal(instantWriting('Write a brief thank-you note to Maya for helping move the bookcase.'),'Maya, thank you for helping move the bookcase. I really appreciate it!');
  assert.equal(instantWriting('Draft a formal thank-you email to Sam Lee for staying late.'),'Sam Lee, thank you for staying late. Your help was greatly appreciated.');
  assert.equal(instantWriting('Write a short thank-you text to Ren for sharing the notes but do not mention the class.'),null);
  assert.equal(instantWriting('Send a thank-you note to Maya for helping move the bookcase'),null);
});
