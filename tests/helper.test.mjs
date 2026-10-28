import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';
import { endpointFor,parseAnswer,completionText,makeQuestionRequest,DEFAULTS,redact,questionKey } from '../src/core.mjs';
import { scanQuestions,extractQuestion,fillAnswer,selectedLetters,isAnswered,diagnostics } from '../src/adapter.mjs';
import { modernQuestion,eightQuestionPage,installModernHandlers } from './fixtures.mjs';

const domFor=html=>new JSDOM(html,{url:'https://mooc1.chaoxing.com/mooc-ans/mooc2/work/dowork?private-token=not-exported',pretendToBeVisual:true});
const result=answer=>({choices:[{message:{content:JSON.stringify({answer,explanation:'测试解析',confidence:.95})}}]});

test('screenshot structure: extracts 8 questions, 26 options and prefers visible letters over data attributes',()=>{
  const dom=domFor(eightQuestionPage()),doc=dom.window.document,questions=scanQuestions(doc);
  assert.equal(questions.length,8);assert.equal(questions.reduce((n,q)=>n+q.options.length,0),26);assert.equal(doc.querySelectorAll('iframe').length,0);
  assert.equal(questions[0].options[0].letter,'A');assert.equal(questions[0].options[0].row.querySelector('span').getAttribute('data'),'D');
  assert.equal(questions[5].type,'judge');assert.equal(questions[0].title.startsWith('测试题目'),true);assert.equal(questions[0].title.includes('单选题'),false);
  dom.window.close();
});
test('one normal click selects custom options and updates the page-owned answer handler once',async()=>{
  const dom=domFor(modernQuestion(1)),doc=dom.window.document,clicks=installModernHandlers(doc),q=scanQuestions(doc)[0];
  const answer=parseAnswer('{"answer":["C"],"confidence":0.99}',q);
  const out=await fillAnswer(q,answer,{verifyDelay:0});assert.equal(out.status,'filled');assert.deepEqual(selectedLetters(q),['C']);assert.equal(clicks.length,1);assert.equal(doc.querySelector('input[type=hidden]').value,'C');
  const again=await fillAnswer(q,answer,{verifyDelay:0});assert.equal(again.status,'skipped');assert.equal(clicks.length,1);
  dom.window.close();
});
test('native radios, multiple-choice toggling and deliberate overwrite use real DOM state',async()=>{
  const dom=domFor(modernQuestion(1,{native:true})+modernQuestion(2,{native:true,type:'多选题'})),doc=dom.window.document;
  const [single,multi]=scanQuestions(doc);
  await fillAnswer(single,parseAnswer('{"answer":"B"}',single),{verifyDelay:0});assert.equal(single.options[1].input.checked,true);
  await fillAnswer(multi,parseAnswer('{"answer":["A","D"]}',multi),{verifyDelay:0});assert.deepEqual(selectedLetters(multi),['A','D']);
  await fillAnswer(multi,parseAnswer('{"answer":["B","D"]}',multi),{overwrite:true,verifyDelay:0});assert.deepEqual(selectedLetters(multi),['B','D']);
  dom.window.close();
});
test('judgement matches actual text even when A is false and B is true',async()=>{
  const dom=domFor(modernQuestion(6,{type:'判断题',options:['错误','正确']}));installModernHandlers(dom.window.document);const q=scanQuestions(dom.window.document)[0];
  const truth=parseAnswer('{"answer":true}',q);assert.deepEqual(truth.letters,['B']);await fillAnswer(q,truth,{verifyDelay:0});assert.deepEqual(selectedLetters(q),['B']);
  const falsehood=parseAnswer('{"answer":false}',q);assert.deepEqual(falsehood.letters,['A']);
  dom.window.close();
});
test('refuses false success, stale questions, stopped runs and mismatched answer fields',async()=>{
  const dom=domFor(modernQuestion(1));installModernHandlers(dom.window.document,{trustedOnly:true});const q=scanQuestions(dom.window.document)[0],a=parseAnswer('{"answer":"B"}',q);
  await assert.rejects(fillAnswer(q,a,{verifyDelay:0}),/未读到预期/);assert.equal(dom.window.document.querySelector('input[type=hidden]').value,'');
  const ctrl=new AbortController();ctrl.abort();await assert.rejects(fillAnswer(q,a,{signal:ctrl.signal}),/停止/);
  q.element.querySelector('.after').textContent='选项已变化';await assert.rejects(fillAnswer(q,a),/变化/);dom.window.close();
});
test('text fields require one answer per actual input and dispatch input/change events',async()=>{
  const dom=domFor('<div class="questionLi"><h3 class="mark_name"><span class="colorShallow">填空题</span>请完成两个空。</h3><input type="text"><textarea></textarea><input type="hidden" name="answertype1" value="2"></div>');
  const q=scanQuestions(dom.window.document)[0];assert.equal(q.blankCount,2);assert.equal(isAnswered(q),false);
  assert.throws(()=>parseAnswer('{"answer":["x"]}',q),/2 个输入区/);
  let events=0;q.fields[0].addEventListener('input',()=>events++);q.fields[0].addEventListener('change',()=>events++);
  await fillAnswer(q,parseAnswer('{"answer":["第一空","第二空"]}',q),{verifyDelay:0});assert.equal(q.fields[0].value,'第一空');assert.equal(q.fields[1].value,'第二空');assert.equal(events,2);dom.window.close();
});
test('malformed model answers never become arbitrary option letters',()=>{
  const dom=domFor(modernQuestion(1)),q=scanQuestions(dom.window.document)[0];
  for(const text of ['Because B is right','{"answer":1}','{"answer":["A","B"]}','{"answer":"J"}','{"answer":null}'])assert.throws(()=>parseAnswer(text,q));
  assert.deepEqual(parseAnswer('答案： B',q).letters,['B']);assert.throws(()=>completionText({choices:[]}));
  assert.equal(endpointFor('https://api.deepseek.com/'),'https://api.deepseek.com/chat/completions');
  assert.equal(endpointFor('https://example.com/v1/chat/completions'),'https://example.com/v1/chat/completions');assert.throws(()=>endpointFor('http://example.com'));
  dom.window.close();
});
test('cache identity includes option order, diagnostics exclude question text and query tokens',()=>{
  const dom=domFor(modernQuestion(1)),doc=dom.window.document,q=scanQuestions(doc)[0];const oldKey=q.key;q.options.reverse();assert.notEqual(questionKey(q),oldKey);
  const data=JSON.stringify(diagnostics(doc,[q]));for(const secret of ['private-token','not-exported','测试题目','第一项'])assert.equal(data.includes(secret),false);
  assert.equal(redact('bad secret-custom-key','secret-custom-key').includes('secret-custom-key'),false);
  const req=makeQuestionRequest(q,DEFAULTS);assert.equal(req.stream,false);assert.equal(req.model,DEFAULTS.model);assert.equal('apiKey'in req,false);dom.window.close();
});
test('legacy wrappers, hidden duplicates and font/image diagnostics are handled explicitly',()=>{
  const html='<div class="TiMu newTiMu"><div class="Zy_TItle"><span class="newZy_TItle">单选题</span><div class="font-cxsecret">正常显示但需核对</div></div><ul class="Zy_ulTop"><li><span class="num_option">A</span><a class="after">甲</a></li><li><span class="num_option">B</span><a class="after">乙</a></li></ul></div>';
  const dom=domFor(html),q=scanQuestions(dom.window.document)[0];assert.ok(q);assert.equal(q.options.length,2);assert.match(q.warnings.join(' '),/字体/);dom.window.close();
});

async function runBundle({answers,apiStatus=200,remember=false,delay=0,stop=false,responseText}={}) {
  const source=await readFile(new URL('../chaoxing-answer-helper.user.js',import.meta.url),'utf8');
  const dom=new JSDOM(eightQuestionPage(),{url:'https://mooc1.chaoxing.com/mooc-ans/mooc2/work/dowork',pretendToBeVisual:true,runScripts:'outside-only'}),win=dom.window,doc=win.document;
  const clicks=installModernHandlers(doc),storageWrites=[],requests=[];let shadow;
  const attach=win.Element.prototype.attachShadow;win.Element.prototype.attachShadow=function(options){shadow=attach.call(this,options);return shadow;};
  win.GM_getValue=()=>({...DEFAULTS,interval:0,apiKey:'fixture-secret-not-real',rememberKey:remember});win.GM_setValue=(k,v)=>storageWrites.push(v);win.GM_registerMenuCommand=()=>{};
  win.GM_xmlhttpRequest=details=>{requests.push(details);let cancelled=false;const timer=setTimeout(()=>{if(!cancelled)details.onload({status:apiStatus,responseText:responseText??(apiStatus===200?JSON.stringify(result(answers?.[requests.length-1]??(requests.length>5?true:['B']))):JSON.stringify({error:{message:'fixture-secret-not-real refused'}})),finalUrl:details.url});},delay);return {abort(){cancelled=true;clearTimeout(timer);details.onabort();}};};
  win.eval(source);
  const form=shadow.querySelector('[data-config]');form.querySelector('[name=apiKey]').value='fixture-secret-not-real';form.querySelector('[name=interval]').value='0';
  shadow.querySelector('[data-action=run]').click();
  if(stop)setTimeout(()=>shadow.querySelector('[data-action=stop]').click(),2);
  for(let i=0;i<300;i++){await new Promise(r=>setTimeout(r,10));if(!shadow.querySelector('[data-action=run]').disabled)break;}
  return {dom,win,doc,shadow,clicks,storageWrites,requests};
}
test('complete bundled script: 8 API replies fill all 26-option fixture correctly, never saves or submits',async()=>{
  const r=await runBundle();
  try{
    assert.equal(r.requests.length,8);assert.equal(r.clicks.length,8);
    const questions=scanQuestions(r.doc);assert.equal(questions.filter(isAnswered).length,8);
    assert.deepEqual(selectedLetters(questions[0]),['B']);assert.deepEqual(selectedLetters(questions[5]),['B']);
    assert.equal(r.shadow.querySelectorAll('.question.success').length,8);
    assert.equal(r.storageWrites.some(v=>Object.hasOwn(v,'apiKey')),false);
    assert.equal(r.requests.every(req=>req.anonymous===true&&req.redirect==='error'),true);
    assert.equal(r.requests.every(req=>JSON.parse(req.data).messages[1].content.includes('测试题目')),true);
    assert.equal(r.shadow.querySelector('[data-log]').textContent.includes('fixture-secret-not-real'),false);
    assert.equal(r.doc.querySelector('#save').onclick,null);assert.equal(r.doc.querySelector('#submit').onclick,null);
  }finally{r.dom.window.close();}
});
test('API 401 stops the batch, redacts the key and makes no answer changes',async()=>{
  const r=await runBundle({apiStatus:401});try{assert.equal(r.requests.length,1);assert.equal(r.clicks.length,0);assert.match(r.shadow.querySelector('[data-log]').textContent,/停止整批/);assert.equal(r.shadow.querySelector('[data-log]').textContent.includes('fixture-secret-not-real'),false);}finally{r.dom.window.close();}
});
test('stop aborts an in-flight API request and no later answer is filled',async()=>{
  const r=await runBundle({delay:100,stop:true});try{await new Promise(r=>setTimeout(r,150));assert.equal(r.requests.length,1);assert.equal(r.clicks.length,0);assert.match(r.shadow.querySelector('[data-log]').textContent,/已停止/);}finally{r.dom.window.close();}
});
test('unrelated page mutations preserve unsaved API fields instead of repainting the panel',async()=>{
  const r=await runBundle();try{
    r.shadow.querySelector('[name=apiKey]').value='unsaved-ephemeral-value';
    const timer=r.doc.createElement('div');timer.textContent='page timer changed';r.doc.body.append(timer);
    await new Promise(resolve=>setTimeout(resolve,950));
    assert.equal(r.shadow.querySelector('[name=apiKey]').value,'unsaved-ephemeral-value');assert.equal(r.requests.length,8);
  }finally{r.dom.window.close();}
});
test('HTML website responses show the exact endpoint and stop after one request',async()=>{
  const r=await runBundle({responseText:'<!DOCTYPE html><html><body>website</body></html>'});
  try {assert.equal(r.requests.length,1);assert.equal(r.clicks.length,0);const log=r.shadow.querySelector('[data-log]').textContent;assert.match(log,/HTML 网页/);assert.match(log,/https:\/\/api\.deepseek\.com\/chat\/completions/);assert.match(log,/停止整批/);}finally{r.dom.window.close();}
});
test('error JSON with HTTP 200 also stops the batch without filling',async()=>{
  const r=await runBundle({responseText:JSON.stringify({error:{message:'gateway says fixture-secret-not-real invalid'}})});
  try {assert.equal(r.requests.length,1);assert.equal(r.clicks.length,0);assert.equal(r.shadow.querySelector('[data-log]').textContent.includes('fixture-secret-not-real'),false);}finally{r.dom.window.close();}
});
test('published variants preserve identity and code while letting platforms own update URLs',async()=>{
  const main=await readFile(new URL('../chaoxing-answer-helper.user.js',import.meta.url),'utf8');
  const meta=await readFile(new URL('../chaoxing-answer-helper.meta.js',import.meta.url),'utf8');
  const platform=await readFile(new URL('../platforms/chaoxing-answer-helper.greasyfork.user.js',import.meta.url),'utf8');
  const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
  assert.match(main,new RegExp('@version\\s+'+pkg.version.replaceAll('.','\\.')));assert.match(main,/@namespace\s+studyflow.chaoxing-answer-helper/);
  assert.ok(main.startsWith(meta));assert.equal(platform.includes('@updateURL'),false);assert.equal(platform.includes('@downloadURL'),false);
  assert.equal(main.split('// ==/UserScript==')[1],platform.split('// ==/UserScript==')[1]);
  assert.equal(endpointFor('https://4sapi.com/v1'),'https://4sapi.com/v1/chat/completions');
});
