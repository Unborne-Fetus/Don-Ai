import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spriteIntent} from '../sprite-ui.mjs';
test('sprite prompts are separate from ordinary writing and unsupported media',()=>{
 assert.deepEqual(spriteIntent('Draw a sprite of a red mushroom'),{caption:'a red mushroom',unsupported:false});
 assert.ok(spriteIntent('Generate a photorealistic image of a building').unsupported);
 assert.ok(spriteIntent('Make an animation of a mushroom').unsupported);
 assert.ok(spriteIntent('Create an image of a castle in 1920x1080').unsupported);
 assert.ok(spriteIntent('Upscale the image to 1080p').unsupported);
 assert.equal(spriteIntent('Write a paragraph about generating an image.'),null);
});
