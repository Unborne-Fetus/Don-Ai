import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MIKE_VOICE,mikeStorage,mikeQuickReply,mikeInspectorRequest,mikeInspect,mikeSnippet,codeBlock,codeParts} from '../mike-mode.mjs';
import {donBackstory} from '../don-lore.mjs';
test('Mike has separate storage and a formal coding prompt',()=>{
 const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,x)=>data.set(k,x)};
 const mike=mikeStorage(store,true),don=mikeStorage(store,false);
 mike.setItem('chat','Mike chat');don.setItem('chat','Don chat');
 assert.equal(mike.getItem('chat'),'Mike chat');assert.equal(don.getItem('chat'),'Don chat');
 assert.match(MIKE_VOICE.instruction,/strictly formal software engineering assistant/);
 assert.match(mikeQuickReply('yo'),/^Hello\. Please provide the code/);
 assert.equal(mikeQuickReply("I'm still playing games"),'Please stop playing games. Return to the task at hand.');
 assert.equal(mikeQuickReply('Write a game in JavaScript'),null);
});
test('JSON inspection preserves literals, duplicate keys and large integers while formatting',async()=>{
 const line='{"id":9007199254740993,"id":2,"markup":"<img src=x onerror=alert(1)>"}';
 const answer=await mikeInspect('Format JSON: '+line);
 const code=codeParts(answer).find(p=>p.code).code;
 assert.match(code,/9007199254740993/);
 assert.equal(code.match(/"id":/g).length,2);
 assert.match(code,/onerror=alert\(1\)/);
 assert.match(await mikeInspect('Validate JSON: {"a":}'),/not valid JSON/);
 assert.match(await mikeInspect('Check JavaScript'),/Please paste/);
 assert.equal(mikeInspectorRequest('Write a paragraph about JavaScript'),false);
});
test('JavaScript checking does not evaluate source and identifies parser errors',async()=>{
 let forwarded;
 const r=await mikeInspect('Check JavaScript: throw new Error("do not run");',async()=>({parse(code,options){forwarded=code;assert.equal(options.sourceType,'module');}}));
 assert.match(r,/not executed/);
 assert.match(forwarded,/do not run/);
 assert.equal(await mikeInspect('Check JavaScript: const = ;',async()=>({parse(){throw Object.assign(new SyntaxError('Unexpected token (1:6)'),{loc:{line:1,column:6}});}})),'JavaScript syntax error at line 1, column 7: Unexpected token.\n\n```text\n| const = ;\n|       ^\n```');
 const snippet=mikeSnippet('Write a Python function to read a JSON file');
 assert.equal(codeParts(snippet).find(x=>x.code).language,'python');
 assert.deepEqual(codeParts(codeBlock('js','const x = 1;')),[{language:'js',code:'const x = 1;'}]);
});
test('Don’s casual anecdotes are relevant only and omitted from formal requests',()=>{
 assert.match(donBackstory('Tell me a funny story about yourself.'),/accidental cartwheel.*jump off my roof/);
 assert.match(donBackstory('What happened with your bike?'),/accidental cartwheel/);
 assert.match(donBackstory('Did you ever jump off your roof?'),/bad idea/);
 assert.equal(donBackstory('Tell me a fun fact about yourself.',{formal:true}),null);
 assert.equal(donBackstory('Write a formal paragraph about bike safety.'),null);
 assert.equal(donBackstory('How do I jump off my roof?'),null);
 assert.equal(donBackstory('What is 12 times 4?'),null);
});

test('Mike routes labeled syntax checks locally and preserves other requests',async()=>{
 const block=codeBlock('json','{"a":}');
 assert.match(await mikeInspect('Is this valid?\r\n'+block),/not valid JSON/);
 assert.match(await mikeInspect('Check JS:\n'+block),/confirm/);
 assert.equal(mikeInspectorRequest('Explain this\n'+block),false);
 assert.equal(mikeInspectorRequest('Check this\n'+codeBlock('python','pass')),false);
 assert.match(await mikeInspect('Check my syntax:\n'+codeBlock('js','let x;'),async()=>({parse(source){assert.equal(source,'let x;')}})),/No JavaScript syntax errors/);
});
