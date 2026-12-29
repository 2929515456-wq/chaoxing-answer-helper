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
test('visible options under aria-hidden remain readable; CSS-hidden options do not',()=>{const dom=domFor(modernQuestion(1));const doc=dom.window.document;doc.querySelector('.stem_answer').setAttribute('aria-hidden','true');assert.equal(scanQuestions(doc)[0].options.length,4);doc.querySelector('.answerBg').style.display='none';assert.equal(scanQuestions(doc)[0].options.length,3);dom.window.close();});
test('scans visible same-origin nested frames and skips hidden frames',()=>{const dom=domFor(modernQuestion(1)+'<iframe></iframe><iframe style="display:none"></iframe>');const doc=dom.window.document;const [frame,hiddenFrame]=doc.querySelectorAll('iframe');frame.contentDocument.body.innerHTML=modernQuestion(2)+'<iframe></iframe>';frame.contentDocument.querySelector('iframe').contentDocument.body.innerHTML=modernQuestion(3);hiddenFrame.contentDocument.body.innerHTML=modernQuestion(4);const questions=scanQuestions(doc);assert.deepEqual(questions.map(q=>q.index),[1,2,3]);assert.deepEqual(questions.map(q=>q.element.id),['question1','question2','question3']);dom.window.close();});
test('invalid API key is rejected before sending',async()=>{const {gmRequest}=await import('../src/transport.mjs');assert.throws(()=>gmRequest('https://example.com/v1/chat/completions','bad key',{},null),/API Key/);});
test('vision capture renders visible content and refuses unsupported shapes or unloaded images',async()=>{const {captureQuestionImage}=await import('../src/adapter.mjs'); const dom=domFor(modernQuestion(1)); try{const doc=dom.window.document,drawn=[]; dom.window.HTMLCanvasElement.prototype.getContext=function(){return {fillRect(){},drawImage(){},measureText(){return {width:10};},fillText(ch){drawn.push(ch);}};}; dom.window.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA=='; const title=doc.querySelector('.mark_name'); title.insertAdjacentHTML('beforeend','<span aria-hidden="true">VISIBLE</span><span style="display:none">HIDDEN</span>'); const q=scanQuestions(doc)[0]; assert.equal(await captureQuestionImage(q),'data:image/png;base64,AA=='); assert.ok(drawn.join('').includes('VISIBLE')); assert.ok(!drawn.join('').includes('HIDDEN')); title.style.backgroundImage='url("fixture.png")'; await assert.rejects(captureQuestionImage(q),/背景图/); title.style.backgroundImage='none'; title.insertAdjacentHTML('beforeend','<svg></svg>'); await assert.rejects(captureQuestionImage(q),/手动校对/); title.querySelector('svg').remove(); title.insertAdjacentHTML('beforeend','<img src="unloaded.png">'); await assert.rejects(captureQuestionImage(q),/图片尚未加载/);}finally{dom.window.close();}});
test('vision request and response validate text and answer',async()=>{const {makeVisionRequest,parseVisionResponse}=await import('../src/core.mjs'); const dom=domFor(modernQuestion(1)); try{const q=scanQuestions(dom.window.document)[0],settings={model:'vision-test',maxTokens:1024},image='data:image/png;base64,AA=='; const req=makeVisionRequest(q,image,settings,true); assert.equal(req.model,'vision-test'); assert.equal(req.messages[0].content[1].image_url.url,image); const wrap=r=>({choices:[{message:{content:JSON.stringify(r)}}]}),r={title:' 题 ',options:q.options.map((_,i)=>'opt'+i),answer:['A'],confidence:0.9}; assert.equal(parseVisionResponse(wrap(r),q).answer,null); assert.equal(parseVisionResponse(wrap(r),q).title,'题'); assert.deepEqual(parseVisionResponse(wrap(r),q,true).answer.letters,['A']); assert.throws(()=>parseVisionResponse(wrap({...r,options:['only']}),q),/不完整/); assert.throws(()=>parseVisionResponse(wrap({...r,answer:['Z']}),q,true)); assert.throws(()=>makeVisionRequest(q,'https://example.com/image.png',settings),/无效/);}finally{dom.window.close();}});
test('bundled multimodal uses separate API and fills without submitting',async()=> {
  const source=await readFile(new URL('../chaoxing-answer-helper.user.js',import.meta.url),'utf8');
  const dom=new JSDOM(modernQuestion(1),{url:'https://mooc1.chaoxing.com/mooc-ans/mooc2/work/dowork',pretendToBeVisual:true,runScripts:'outside-only'});
  const win=dom.window,doc=win.document,clicks=installModernHandlers(doc),requests=[],writes=[]; let shadow;
  try {
  const attach=win.Element.prototype.attachShadow; win.Element.prototype.attachShadow=function(options){shadow=attach.call(this,options);return shadow;};
  win.HTMLCanvasElement.prototype.getContext=function(){return {fillRect(){},drawImage(){},measureText(){return {width:10};},fillText(){}};};
  win.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
  win.GM_getValue=()=>({...DEFAULTS,interval:0}); win.GM_setValue=(k,v)=>writes.push(v); win.GM_registerMenuCommand=()=>{};
  const options=scanQuestions(doc)[0].options.map((_,i)=>'选项'+i);
  const content=JSON.stringify({title:'识别题干',options,answer:['B'],confidence:0.9,explanation:'测试'});
  win.GM_xmlhttpRequest=d=>{requests.push(d);setTimeout(()=>d.onload({status:200,responseText:JSON.stringify({choices:[{message:{content}}]})}),0);return {abort(){}};};
  const original=scanQuestions(doc)[0].element; original.id='same-id';
  win.eval(source);
  const vf=shadow.querySelector('[data-vision]'); assert.ok(vf);
  vf.querySelector('[name=visionURL]').value='https://vision.example/v1';
  vf.querySelector('[name=visionModel]').value='vision-test'; vf.querySelector('[name=visionKey]').value='vision-secret-not-real';
  shadow.querySelector('[name=autoFill]').checked=true; shadow.querySelector('[name=interval]').value='0';
  const submit=doc.createElement('button'); submit.type='submit'; submit.textContent='提交'; doc.body.append(submit); let submits=0; submit.addEventListener('click',()=>submits++);
  vf.querySelector('[data-vision-ocr]').click();
  for(let i=0;i<200;i++){await new Promise(r=>setTimeout(r,10)); if(shadow.textContent.includes('视觉识别结果需手动校对')&&!shadow.querySelector('[data-vision-ocr]').disabled)break;}
  assert.equal(requests.length,1); assert.equal(clicks.length,0); assert.ok(shadow.textContent.includes('视觉识别结果需手动校对'));
  assert.ok(JSON.stringify(JSON.parse(requests[0].data)).includes('只逐字转录'));
  const edits=['人工校对题干',...options.map(x=>x+'校对')]; win.prompt=()=>edits.shift(); shadow.querySelector('[data-edit]').click();
  assert.ok(shadow.textContent.includes('人工校对题干')); assert.ok(shadow.textContent.includes('选项0校对'));
  win.prompt=()=>null; shadow.querySelector('[data-edit]').click(); assert.ok(shadow.textContent.includes('人工校对题干'));
  shadow.querySelector('[data-action=scan]').click(); assert.ok(shadow.textContent.includes('人工校对题干'));
  shadow.querySelector('[data-vision-run]').click();
  for(let i=0;i<200;i++){await new Promise(r=>setTimeout(r,10)); if(requests.length===2&&!shadow.querySelector('[data-vision-run]').disabled)break;}
  assert.equal(requests.length,2);
  assert.equal(requests[0].url,'https://vision.example/v1/chat/completions');
  assert.equal(requests[0].headers.Authorization,'Bearer vision-secret-not-real');
  const body=JSON.parse(requests[0].data); assert.equal(body.model,'vision-test'); assert.ok(JSON.stringify(body).includes('data:image/png;base64,AA=='));
  assert.ok(clicks.length>0);
  assert.deepEqual(selectedLetters(scanQuestions(doc)[0]),['B']); assert.equal(submits,0);
  assert.ok(!writes.some(x=>JSON.stringify(x).includes('vision-secret-not-real')));
  const clone=original.cloneNode(true); original.after(clone); shadow.querySelector('[data-action=scan]').click();
let cards=shadow.querySelectorAll('article.question'); assert.equal(cards.length,2);
assert.equal(cards[0].querySelector('summary').textContent,'人工校对题干'); assert.notEqual(cards[1].querySelector('summary').textContent,'人工校对题干');
original.remove(); shadow.querySelector('[data-action=scan]').click(); cards=shadow.querySelectorAll('article.question'); assert.equal(cards.length,1); assert.notEqual(cards[0].querySelector('summary').textContent,'人工校对题干');
} finally {dom.window.close();}
})