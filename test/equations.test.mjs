import {test} from 'node:test';
import assert from 'node:assert/strict';
import {equationAnswer} from '../equations.mjs';
test('exact reported equation is solved without the model',()=>{
  assert.equal(equationAnswer('x = 34*8-7'),'x = 265');
  assert.equal(equationAnswer('X = 34×8−7'),'X = 265');
});
test('linear equations support grouping, negatives, implicit multiplication and two sides',()=>{
  for(const [prompt,result] of [
    ['Solve for x: 2x + 3 = 11','x = 4'],
    ['2(x-2) = x+5','x = 9'],
    ['-(x-2)=x+3','x = -0.5'],
    ['y/3=2','y = 6'],
    ['2x=2x','Any value of x satisfies the equation.'],
    ['2x=2x+1','No solution.'],
    ['2+2=5','False. The sides are 4 and 5.'],
  ])assert.equal(equationAnswer(prompt),result,prompt);
});
test('nonlinear, undefined, invalid and non-math input are not misrepresented',()=>{
  assert.match(equationAnswer('x^3 + x = 4'),/linear equations/);
  assert.match(equationAnswer('x=4/0'),/undefined/);
  assert.match(equationAnswer('x=1 2'),/Check/);
  for(const v of ['Write about x = 42','yo','x and y = 3','x =','x=1; prompt(0)'])assert.equal(equationAnswer(v),null);
});
