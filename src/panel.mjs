import { VERSION, DEFAULTS, endpointFor, questionKey, parseAnswer, completionText, redact, makeQuestionRequest, formatAnswer } from './core.mjs';
import { scanQuestions, isAnswered, fillAnswer, diagnostics, abortableWait } from './adapter.mjs';
import { gmRequest } from './transport.mjs';
import { makeVisionRequest, parseVisionResponse } from './core.mjs'; import { captureQuestionImage } from './adapter.mjs';

const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeLabels={single:'单选',multiple:'多选',judge:'判断',blank:'填空',text:'简答',unknown:'未知'};
const SAVE_KEY='cx-answer-helper.config.v1';

export function mountHelper({doc=document,transport=gmRequest,storage={get:()=>GM_getValue(SAVE_KEY,null),set:value=>GM_setValue(SAVE_KEY,value)},verifyDelay=120}={}) {
  if(doc.getElementById('cx-answer-helper-host'))return;
  const host=doc.createElement('div');host.id='cx-answer-helper-host';host.style.cssText='all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483000;color-scheme:light';
  const shadow=host.attachShadow({mode:'closed'}),style=doc.createElement('style');style.textContent=/*__CSS__*/'';shadow.append(style);
  const shell=doc.createElement('div');shadow.append(shell);doc.documentElement.append(host);
  let saved={};try{saved=storage.get()??{};}catch{}
  let visionSaved=saved.vision&&typeof saved.vision==='object'?saved.vision:{}; let visionCfg={baseURL:String(visionSaved.baseURL??''),model:String(visionSaved.model??''),rememberKey:visionSaved.rememberKey===true}; let visionKey=visionCfg.rememberKey&&typeof visionSaved.apiKey==='string'?visionSaved.apiKey:'';
    let cfg={...DEFAULTS,...saved};
  let key=cfg.rememberKey&&typeof cfg.apiKey==='string'?cfg.apiKey:'';
  cfg={baseURL:String(cfg.baseURL??DEFAULTS.baseURL),model:String(cfg.model??DEFAULTS.model),timeout:validNum(cfg.timeout,15,300,90),maxTokens:validNum(cfg.maxTokens,256,32768,4096),interval:validNum(cfg.interval,0,60000,1200),autoFill:cfg.autoFill!==false,skipAnswered:cfg.skipAnswered!==false,rememberKey:cfg.rememberKey===true};
  let open=true,running=false,controller=null,questions=[],chosen=new Set(),results=new Map(),logs=[],ackFont=false,disposed=false;
  const $=selector=>shadow.querySelector(selector),$$=selector=>[...shadow.querySelectorAll(selector)];
  const elementIds=new WeakMap(); let nextElementId=0; const itemId=q=>{if(!elementIds.has(q.element))elementIds.set(q.element,++nextElementId); return elementIds.get(q.element)+'|'+q.key;};
  const corrections=new Map();
  function applyCorrection(q,c){q.title=c.title; q.options.forEach((o,i)=>o.text=c.options[i]); if(c.vision){if(!q.warnings.includes('视觉识别结果需手动校对'))q.warnings.push('视觉识别结果需手动校对');}else q.warnings=q.warnings.filter(w=>!w.includes('自定义字体')&&!w.includes('视觉识别结果')&&!w.includes('包含未识别图片'));}
  function editQuestion(id){if(running)return; const q=questions.find(x=>itemId(x)===id); if(!q)return; const title=doc.defaultView.prompt('校对题干（取消放弃）',q.title); if(title===null||!title.trim())return; const options=[]; for(const o of q.options){const value=doc.defaultView.prompt('校对选项 '+o.letter+'（取消放弃）',o.text); if(value===null||!value.trim())return; options.push(value.trim());} const c={title:title.trim(),options,vision:false}; corrections.set(id,c); applyCorrection(q,c); results.delete(id); render();}
  function validNum(n,min,max,fallback){return Number.isFinite(Number(n))&&Number(n)>=min&&Number(n)<=max?Number(n):fallback;}
  function log(message){logs.push(`[${new Date().toLocaleTimeString('zh-CN',{hour12:false})}] ${redact(message,key)}`);if(logs.length>180)logs.shift();const el=$('[data-log]');if(el){el.textContent=logs.join('\n');el.scrollTop=el.scrollHeight;}}
  function saveConfig() {
    const form=$('[data-config]');if(!form?.reportValidity())return false;
    const f=new FormData(form);
    try{endpointFor(f.get('baseURL'));}catch(e){log(e.message);return false;}
    cfg={baseURL:f.get('baseURL').trim(),model:f.get('model').trim(),timeout:Number(f.get('timeout')),maxTokens:Number(f.get('maxTokens')),interval:Number(f.get('interval')),autoFill:!!f.get('autoFill'),skipAnswered:!!f.get('skipAnswered'),rememberKey:!!f.get('rememberKey')};
    key=String(f.get('apiKey')).trim();ackFont=!!f.get('ackFont');
    if(!cfg.model){log('请填写模型名。');return false;}
    try{storage.set({...cfg,vision:{...visionCfg,...(visionCfg.rememberKey?{apiKey:visionKey}:{})},...(cfg.rememberKey?{apiKey:key}:{})});}catch{log('配置写入失败，本次仍可使用。');}
    return true;
  }
  function render() {
    const filled=[...results.values()].filter(r=>r.status==='filled').length;
    shell.innerHTML=`<section class="panel ${open?'':'hidden'}" aria-label="知习作业辅助面板"><header><div><b>知习 · 题目辅助</b><span>v${VERSION} · 当前页面</span></div><button data-action="close" aria-label="收起面板">−</button></header><div class="body"><div class="summary"><span><strong>${questions.length}</strong> 道题</span><span><strong>${questions.reduce((n,q)=>n+q.options.length,0)}</strong> 个选项</span><span><strong>${filled}</strong> 已回填</span><span class="state">${running?'处理中…':'就绪'}</span></div><div class="main-actions"><button class="primary" data-action="run" ${running?'disabled':''}>识别 → 回答 → 回填</button><button data-action="scan" ${running?'disabled':''}>重新识别</button><button class="stop" data-action="stop" ${running?'':'disabled'}>停止</button></div><p class="notice">按所选题目逐题处理。回填可能触发页面自身的自动保存；脚本不点击保存或交卷。</p>
    <details class="config" ${!key?'open':''}><summary>API 配置与运行选项</summary><form data-config><fieldset ${running?'disabled':''}><div class="presets"><button type="button" data-preset="deepseek">DeepSeek</button><button type="button" data-preset="qwen">通义千问</button></div><label>Base URL<input name="baseURL" type="url" required placeholder="https://…/v1" value="${escapeHTML(cfg.baseURL)}"></label><label>模型名称<input name="model" required maxlength="160" value="${escapeHTML(cfg.model)}"></label><label>API Key<input name="apiKey" type="password" autocomplete="off" spellcheck="false" placeholder="填写你的服务商密钥"></label><label class="check"><input name="rememberKey" type="checkbox" ${cfg.rememberKey?'checked':''}>在脚本管理器存储中记住密钥（选填）</label><div class="three"><label>超时 / 秒<input name="timeout" type="number" required min="15" max="300" value="${cfg.timeout}"></label><label>输出 Token<input name="maxTokens" type="number" required min="256" max="32768" value="${cfg.maxTokens}"></label><label>题间隔 / 毫秒<input name="interval" type="number" required min="0" max="60000" value="${cfg.interval}"></label></div><label class="check"><input name="autoFill" type="checkbox" ${cfg.autoFill?'checked':''}>取得答案后自动回填（取消则只显示答案）</label><label class="check"><input name="skipAnswered" type="checkbox" ${cfg.skipAnswered?'checked':''}>跳过已作答题目</label><label class="check"><input name="ackFont" type="checkbox" ${ackFont?'checked':''}>已核对自定义字体题目的预览文字</label><div class="buttons"><button type="submit">保存配置</button><button type="button" data-action="test">保存并测试 API</button><button type="button" data-action="clear-key">清除密钥</button></div><p class="tiny">默认不保存密钥。点击运行后，所选题干和选项将发送给上方 API 服务商。</p></fieldset></form></details>
    <div class="list-head"><b>题目预览与结果</b><div><button data-action="select" ${running?'disabled':''}>全选未答</button><button data-action="deselect" ${running?'disabled':''}>全不选</button></div></div><div class="question-list">${questions.length?questions.map(q=>{
      const id=itemId(q),r=results.get(id),answered=isAnswered(q);
      return `<article class="question ${r?.status==='filled'?'success':''}"><div class="q-head"><label class="check"><input type="checkbox" data-choice="${escapeHTML(id)}" ${chosen.has(id)?'checked':''} ${running?'disabled':''}><b>第 ${q.index} 题</b></label><span class="tag">${typeLabels[q.type]}</span>${answered?'<span class="tag">已有作答</span>':''}${r?`<span class="stage">${escapeHTML(({pending:'请求中',answered:'已获取',filled:'已回填',skipped:'已跳过',error:'需处理'})[r.status])}</span>`:''}</div><details><summary>${escapeHTML(q.title)}</summary><div class="option-preview">${q.options.map(o=>`<p>${escapeHTML(o.letter)}. ${escapeHTML(o.text)}</p>`).join('')}${q.blankCount?`<p>输入区：${q.blankCount} 个</p>`:''}</div></details>${q.warnings.length?`<p class="warning">${escapeHTML(q.warnings.join('；'))}</p>`:''}${r?.answer?`<div class="answer"><b>模型答案：${escapeHTML(formatAnswer(r.answer))}</b>${r.answer.confidence!==null?`<span>模型自报把握：${Math.round(r.answer.confidence*100)}%</span>`:''}<p>${escapeHTML(r.answer.explanation)}</p></div>`:''}${r?.message?`<p class="message">${escapeHTML(r.message)}</p>`:''}${r?.answer&&!running?`<button class="fill-one" data-fill="${escapeHTML(id)}">回填本题${answered?'（覆盖现有答案）':''}</button>`:''}</article>`;
    }).join(''):'<div class="empty">尚未发现题目。<br>作业加载后点击「重新识别」。</div>'}</div><details class="diagnostic"><summary>运行日志与结构诊断</summary><pre data-log></pre><div class="buttons"><button data-action="diagnostic">导出结构诊断</button><button data-action="export">导出本次答案</button></div><p class="tiny">结构诊断只含路径、元素类型和数量，不含题目正文、Cookie 或密钥。</p></details><p class="foot">模型答案需核对；选中状态核验不代表答案正确或服务器已保存。</p></div></section><button class="launcher" data-action="toggle">${open?'收起知习':'知习 · 题目助手'}${running?' · 处理中':''}</button>`;
    $('[name=apiKey]').value=key;$('[data-log]').textContent=logs.join('\n');
    const visionBox=doc.createElement('details'); visionBox.className='config'; visionBox.innerHTML='<summary>多模态 API 配置与运行</summary><form data-vision></form>';
    const vf=visionBox.querySelector('form');
    vf.insertAdjacentHTML('beforeend','<label>Base URL<input name="visionURL" type="url" required placeholder="https://.../v1"></label><label>模型名称<input name="visionModel" required></label>');
    vf.insertAdjacentHTML('beforeend','<label>API Key<input name="visionKey" type="password" autocomplete="off" spellcheck="false"></label><label class="check"><input name="visionRemember" type="checkbox">在脚本管理器存储此密钥（选填）</label>');
    vf.insertAdjacentHTML('beforeend','<div class="buttons"><button type="submit">保存多模态配置</button><button type="button" data-vision-run>多模态识别、回答与回填</button><button type="button" data-vision-clear>清除多模态密钥</button></div><p class="tiny">使用上方回填和跳过已有作答设置；不会自动提交。</p>');
    vf.querySelector('[name=visionURL]').value=visionCfg.baseURL; vf.querySelector('[name=visionModel]').value=visionCfg.model;
    vf.querySelector('[name=visionKey]').value=visionKey; vf.querySelector('[name=visionRemember]').checked=visionCfg.rememberKey;
    vf.querySelectorAll('input,button').forEach(el=>el.disabled=running); $('.list-head').before(visionBox);
    vf.onsubmit=e=>{e.preventDefault();if(saveVisionConfig())log('多模态配置已保存。');};
vf.querySelector('[data-vision-run]').onclick=()=>runVisionBatch(); vf.querySelector('[data-vision-clear]').onclick=()=>clearVisionKey(); const ocr=doc.createElement('button'); ocr.type='button'; ocr.dataset.visionOcr=''; ocr.textContent='仅识别题干和选项'; ocr.disabled=running; ocr.onclick=()=>runVisionBatch(false); vf.querySelector('.buttons').append(ocr);
    
$$('[data-action]').forEach(el=>el.onclick=()=>act(el.dataset.action));
    $$('[data-choice]').forEach(el=>el.onchange=()=>el.checked?chosen.add(el.dataset.choice):chosen.delete(el.dataset.choice));
    $$('[data-fill]').forEach(el=>el.onclick=()=>fillOne(el.dataset.fill));
    $$('article.question').forEach((el,i)=>{const b=doc.createElement('button'); b.type='button'; b.textContent='校对题干与选项'; b.dataset.edit=itemId(questions[i]); b.disabled=running; b.onclick=()=>editQuestion(b.dataset.edit); el.append(b);});
    $('[data-config]').onsubmit=e=>{e.preventDefault();if(saveConfig())log('配置已保存。'+(cfg.rememberKey?'密钥保存在脚本管理器存储中。':'密钥仅保留在本页内存。'));};
    $$('[data-preset]').forEach(el=>el.onclick=()=>{const qwen=el.dataset.preset==='qwen';$('[name=baseURL]').value=qwen?'https://dashscope.aliyuncs.com/compatible-mode/v1':'https://api.deepseek.com';$('[name=model]').value=qwen?'qwen3.8-max':'deepseek-flash';});
  }
  function saveVisionConfig() {
    const f=$('[data-vision]'); if(!f||!f.reportValidity())return false;
    const d=new FormData(f),baseURL=String(d.get('visionURL')??'').trim(),model=String(d.get('visionModel')??'').trim();
    try{endpointFor(baseURL);}catch(e){log(e.message);return false;} if(!model){log('请填写多模态模型名。');return false;}
    visionCfg={baseURL,model,rememberKey:!!d.get('visionRemember')}; visionKey=String(d.get('visionKey')??'').trim();
    try{storage.set({...cfg,vision:{...visionCfg,...(visionCfg.rememberKey?{apiKey:visionKey}:{})},...(cfg.rememberKey?{apiKey:key}:{})});}catch{log('多模态配置写入失败，本次仍可使用。');}
    return true;
  }
  function clearVisionKey(){visionKey='';visionCfg.rememberKey=false;try{storage.set({...cfg,vision:visionCfg,...(cfg.rememberKey?{apiKey:key}:{})});}catch{}render();log('已清除多模态密钥。');}
  async function runVisionBatch(solve=true) {
    if(running||!saveVisionConfig())return; if(!visionKey){log('请填写多模态 API Key。');$('[name=visionKey]').focus();return;}
    const g=new FormData($('[data-config]'));
    const snapshot={...cfg,...visionCfg,apiKey:visionKey};
    snapshot.autoFill=!!g.get('autoFill'); snapshot.skipAnswered=!!g.get('skipAnswered');
    snapshot.timeout=validNum(g.get('timeout'),15,300,cfg.timeout);
    snapshot.interval=validNum(g.get('interval'),0,60000,cfg.interval);
    snapshot.maxTokens=validNum(g.get('maxTokens'),256,32768,cfg.maxTokens);
    scan({quiet:true}); const batch=questions.filter(q=>chosen.has(itemId(q)));
    if(!batch.length){log('没有选中的题目。');return;}
    controller=new AbortController(); const signal=controller.signal; running=true; render();
    log('开始多模态处理 '+batch.length+' 道题。');
    for(let i=0;i<batch.length;i++) {
      if(signal.aborted)break; const q=batch[i],id=itemId(q);
      try {
        if(solve&&snapshot.skipAnswered&&isAnswered(q)){results.set(id,{status:'skipped',message:'已有作答，已跳过。'});render();continue;}
        if(solve&&q.type==='unknown')throw new Error('无法识别题型。');
        results.set(id,{status:'pending'}); render(); log('第 '+q.index+' 题：正在捕获图像。');
        const image=await captureQuestionImage(q); if(signal.aborted)break;
        const request=makeVisionRequest(q,image,snapshot,solve);
        const data=await transport({endpoint:endpointFor(snapshot.baseURL),apiKey:snapshot.apiKey,request,signal,timeout:snapshot.timeout*1000});
        if(signal.aborted)break; const rec=parseVisionResponse(data,q,false); const c={title:rec.title,options:rec.options,vision:true}; if(!solve||!corrections.has(id)||corrections.get(id).vision){corrections.set(id,c); applyCorrection(q,c);} if(!solve){results.delete(id); log('第 '+q.index+' 题识别完成，请手动校对。'); render();}else{const answer=parseVisionResponse(data,q,true).answer;
        const message='识别题干：'+rec.title+'；选项：'+rec.options.join(' / ');
        results.set(id,{status:'answered',answer,message});
        if(snapshot.autoFill&&answer.confidence!==null&&answer.confidence<0.65){results.set(id,{status:'answered',answer,message:message+'；置信度低于 65%，未自动回填。'});}
        else if(snapshot.autoFill){const result=await fillAnswer(q,answer,{signal,overwrite:!snapshot.skipAnswered,verifyDelay});results.set(id,{...result,answer,message:message+'；'+(result.message??'')});}
        log('第 '+q.index+' 题：'+formatAnswer(answer)); render();}
      } catch(e) {
        if(signal.aborted)break; const safe=redact(String(e.message??e),snapshot.apiKey);
        results.set(id,{...results.get(id),status:'error',message:safe}); log('第 '+q.index+' 题：'+safe); render();
        if([401,403,429].includes(e.status)||e.configuration){log('接口配置、鉴权或限流错误，已停止。');break;}
      }
      if(i<batch.length-1&&!signal.aborted){try{await abortableWait(snapshot.interval,signal);}catch{break;}}
    }
    for(const [id,r] of results)if(r.status==='pending')results.set(id,{status:'skipped',message:'请求已停止，未回填。'});
    running=false; controller=null; render(); log(signal.aborted?'已停止。':'多模态处理结束，请核对答案和保存状态。');
  }
  function scan({quiet=false,onlyIfChanged=false}={}) {
    const next=scanQuestions(doc);
    if(onlyIfChanged&&questions.length===next.length&&questions.every((q,i)=>q.element===next[i].element&&q.key===next[i].key))return;
    const previous=new Map(questions.map(q=>[itemId(q),chosen.has(itemId(q))]));
    questions=next;
    for(const q of questions){const c=corrections.get(itemId(q)); if(c)applyCorrection(q,c);}
    chosen=new Set(questions.filter(q=>previous.has(itemId(q))?previous.get(itemId(q)):!isAnswered(q)).map(itemId));
    render();if(!quiet)log(`读取到 ${questions.length} 道题、${questions.reduce((n,q)=>n+q.options.length,0)} 个选项。`);
  }
  function download(name,data) {
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download=name;shadow.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  function act(name) {
    if(name==='toggle'||name==='close'){if(!running)saveConfig();open=name==='close'?false:!open;render();return;}
    if(name==='stop'){controller?.abort();log('已请求停止；尚未回填的答案不会继续写入。');return;}
    if(running)return;
    if(name==='run')return runBatch();
    if(name==='test')return testAPI();
    if(name==='scan'){saveConfig();scan();return;}
    if(name==='select'){questions.filter(q=>!isAnswered(q)).forEach(q=>chosen.add(itemId(q)));render();return;}
    if(name==='deselect'){chosen.clear();render();return;}
    if(name==='clear-key'){key='';cfg.rememberKey=false;try{storage.set({...cfg,vision:{...visionCfg,...(visionCfg.rememberKey?{apiKey:visionKey}:{})}});}catch{}render();log('已清除内存与脚本存储中的密钥。');return;}
    if(name==='diagnostic')return download('chaoxing-structure-diagnostic.json',diagnostics(doc,questions));
    if(name==='export')return download('chaoxing-answer-results.json',questions.map(q=>({number:q.index,type:q.type,question:q.title,options:q.options.map(({letter,text})=>({letter,text})),result:results.get(itemId(q))??null})));
  }
  function checkReady() {
    if(!saveConfig())return false;
    if(!key){log('请先填写 API Key。');$('[name=apiKey]').focus();return false;}
    return true;
  }
  async function testAPI() {
    if(!checkReady())return;
    const snapshot={...cfg},apiKey=key;controller=new AbortController();const signal=controller.signal;running=true;render();log('正在发送一条小型 API 测试请求…');
    try{
      const data=await transport({endpoint:endpointFor(snapshot.baseURL),apiKey,timeout:snapshot.timeout*1000,signal,request:{model:snapshot.model,stream:false,max_tokens:snapshot.maxTokens,messages:[{role:'user',content:'请只回复：连接成功。'}]}});
      if(!signal.aborted)log('API 已返回有效正文：'+completionText(data).slice(0,100));
    }catch(e){log(redact(e.message,apiKey));}finally{running=false;controller=null;render();}
  }
  async function runBatch() {
    if(!checkReady())return;
    scan({quiet:true});
    const batch=questions.filter(q=>chosen.has(itemId(q)));
    if(!batch.length){log('没有选中待处理题目。');return;}
    const snapshot={...cfg},apiKey=key;controller=new AbortController();const signal=controller.signal;running=true;render();
    log(`开始处理 ${batch.length} 道题；${snapshot.autoFill?'取得答案后回填':'只显示答案'}。`);
    log('API 请求地址：'+endpointFor(snapshot.baseURL));
    for(let i=0;i<batch.length;i++) {
      if(signal.aborted)break;
      const q=batch[i],id=itemId(q);
      try{
        if(snapshot.skipAnswered&&isAnswered(q)){results.set(id,{status:'skipped',message:'已有作答，已跳过。'});render();continue;}
        const blockers=q.warnings.filter(w=>!w.includes('自定义字体')||!ackFont);
        if(blockers.length)throw new Error(blockers.join('；'));
        if(q.type==='unknown')throw new Error('无法识别题型。');
        results.set(id,{status:'pending'});render();log(`第 ${q.index} 题：请求模型。`);
        const data=await transport({endpoint:endpointFor(snapshot.baseURL),apiKey,request:makeQuestionRequest(q,snapshot),signal,timeout:snapshot.timeout*1000});
        if(signal.aborted)break;
        const answer=parseAnswer(completionText(data),q);results.set(id,{status:'answered',answer});
        if(snapshot.autoFill){
          if(answer.confidence!==null&&answer.confidence<0.65)results.set(id,{status:'answered',answer,message:'模型自报把握低于 65%，仅显示答案，未自动回填。'});
          else {const result=await fillAnswer(q,answer,{signal,overwrite:!snapshot.skipAnswered,verifyDelay});results.set(id,{...result,answer});}
        }
        log(`第 ${q.index} 题：${formatAnswer(answer)}；${results.get(id).message??'已取得答案。'}`);render();
      }catch(e){
        if(signal.aborted)break;
        const prior=results.get(id);results.set(id,{...prior,status:'error',message:redact(e.message,apiKey)});log(`第 ${q.index} 题：${redact(e.message,apiKey)}`);render();
        if([401,403,429].includes(e.status)||e.configuration){log('接口配置/鉴权/额度/限流错误，已停止整批请求。');break;}
      }
      if(i<batch.length-1&&!signal.aborted)try{await abortableWait(snapshot.interval,signal);}catch{break;}
    }
    for(const [id,r]of results)if(r.status==='pending')results.set(id,{status:'skipped',message:'请求已停止，未回填。'});
    running=false;controller=null;render();log(signal.aborted?'已停止。':'本批处理结束，请在原页面核对答案和保存状态。');
  }
  async function fillOne(id) {
    const q=questions.find(q=>itemId(q)===id),prior=results.get(id);if(!q||!prior?.answer)return;
    if(!saveConfig())return;
    if(isAnswered(q)&&!doc.defaultView.confirm(`第 ${q.index} 题已有答案，确定用模型答案覆盖？`))return;
    running=true;controller=new AbortController();render();
    try{const result=await fillAnswer(q,prior.answer,{signal:controller.signal,overwrite:true,verifyDelay});results.set(id,{...result,answer:prior.answer});log(`第 ${q.index} 题：${result.message}`);}catch(e){results.set(id,{...prior,status:'error',message:redact(e.message,key)});log(e.message);}finally{running=false;controller=null;render();}
  }
  render();scan();log('脚本已注入。尚未请求 API，也未修改页面答案。');
  let refreshTimer;
  const observer=new doc.defaultView.MutationObserver(records=>{
    if(running||disposed||!records.some(r=>r.addedNodes.length||r.removedNodes.length))return;
    clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(!running&&!disposed)scan({quiet:true,onlyIfChanged:true});},800);
  });
  observer.observe(doc.body,{childList:true,subtree:true});
  return {open(){open=true;render();},destroy(){disposed=true;controller?.abort();observer.disconnect();clearTimeout(refreshTimer);host.remove();}};
}
