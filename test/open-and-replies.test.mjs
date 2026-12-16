import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mathPromptText,expressionWithVariable,equationAnswer} from '../equations.mjs';
import {calculate,expressionFromPrompt} from '../core.mjs';
import {explanationIntent,groundedParagraph} from '../topic-notes.mjs';
import {cleanDraft,completeParagraph,screenReply} from '../reply-guard.mjs';

test('instruction before or after a math expression does not send it to the model',()=>{
  const expected=expressionWithVariable('2x + ln4');
  for(const p of [
    '2x + ln4 simplify it','2x + ln4, simplify this please.',
    'Could you simplify 2x + ln4?', 'please evaluate: 2x + ln4',
    '2x + ln4; please simplify it!',
  ])assert.equal(expressionWithVariable(mathPromptText(p)),expected,p);
  assert.equal(equationAnswer(mathPromptText('3x + 2 = 11 solve')) ,null);
  assert.equal(equationAnswer(mathPromptText('3x + 2 = 11, simplify it')), 'x = 3');
  assert.equal(calculate(expressionFromPrompt(mathPromptText('7 * 9, calculate it'))),63);
  assert.equal(expressionWithVariable(mathPromptText('Write a paragraph about 2x + ln4')) ,null);
});
test('short formal explanatory phrasing finds the same accurate factual note',()=>{
  for(const p of [
    'Write a short paragraph explaining why the sky looks blue.',
    'Could you write a brief formal paragraph that explains how the sky gets its blue color?',
    'Please give me a formal paragraph on why we see a blue sky.',
  ]){
    const result=groundedParagraph(explanationIntent(p),true);
    assert.match(result,/Rayleigh scattering/);
  }
  assert.equal(explanationIntent('Write a short paragraph explaining why we have traffic.'),null);
});
test('draft cleanup removes a preamble and incomplete ending, not the answer',()=>{
  const text=cleanDraft('Sure! Here is a short paragraph:\nBridges bear loads. Their decks support traffic. The next');
  assert.equal(completeParagraph(text),'Bridges bear loads. Their decks support traffic.');
  assert.equal(screenReply('2x + ln4 simplify it','To be honest this is one of the most challenging questions I’ve had so far.'),null);
  assert.equal(screenReply('Write a paragraph','This seems interesting. Could you rephrase it?',null,true),null);
});
