import { cleanText, typeFromLabel, truthValue, questionKey } from './core.mjs';

const CONTAINERS=['.questionLi','.TiMu.newTiMu','.TiMu.divQuestion','.divQuestion','div[id^="question"]'];
const TITLE='.mark_name, .Zy_TItle, .question-title, .stem';
const SELECTED_CLASSES=['check_answer','checked','selected','cur','active','check_bg'];
function hidden(element, ignoreAria = false) {
  if(element.hidden || element.closest('[hidden]') || (!ignoreAria && element.closest('[aria-hidden="true"]')))return true;
  for(let node=element;node && node.nodeType===1;node=node.parentElement) {
    const style=node.ownerDocument.defaultView.getComputedStyle(node);
    if(style.display==='none'||style.visibility==='hidden')return true;
  }
  return false;
}
function textWithout(element,selector) {
  const clone=element.cloneNode(true);clone.querySelectorAll(selector).forEach(n=>n.remove());
  return cleanText(clone.textContent);
}
function editableFields(element) {
  const fields=[...element.querySelectorAll('textarea,input[type="text"],input:not([type]),[contenteditable="true"]')]
    .filter(el=>!hidden(el)&&!el.disabled&&!el.readOnly&&!el.closest('[contenteditable="true"] [contenteditable="true"]'));
  for(const frame of element.querySelectorAll('iframe')) {
    try { const body=frame.contentDocument?.body; if(body?.getAttribute('contenteditable')==='true'&&!hidden(frame))fields.push(body); } catch {}
  }
  return fields.filter((el,i,all)=>!all.some((parent,j)=>j!==i&&parent.contains(el)));
}
export function extractQuestion(element,index=0) {
  const titleNode=element.querySelector(TITLE);
  if(!titleNode)return null;
  const label=cleanText(titleNode.textContent);
  const typeHint=cleanText(titleNode.querySelector('.colorShallow,.newZy_TItle')?.textContent)||label;
  const title=textWithout(titleNode,'.colorShallow,.newZy_TItle,script,style,.cha-status')
    .replace(/^\s*\d+\s*[.．、]\s*/,'').replace(/^\s*[(（【\[]?(?:单选题|多选题|判断题|填空题|简答题)[)）】\]]?\s*/,'').trim();
  if(!title)return null;
  let rows=[...element.querySelectorAll('.answerBg')];
  if(!rows.length)rows=[...element.querySelectorAll('ul.Zy_ulTop > li')];
  if(!rows.length)rows=[...element.querySelectorAll('label')].filter(el=>el.querySelector('input[type="radio"],input[type="checkbox"]'));
  if(!rows.length)rows=[...element.querySelectorAll('input[type="radio"],input[type="checkbox"]')].map(input=>input.closest('li,label')??input.parentElement);
  rows=[...new Set(rows)].filter(el=>!hidden(el,true));
  const options=rows.map((row,i)=>{
    const marker=row.querySelector('[class*="num_option"], .option-letter');
    const visible=cleanText(marker?.textContent).toUpperCase();
    // The visible letter is authoritative; some pages use unrelated `data` values.
    const attr=cleanText(marker?.getAttribute('data')).toUpperCase();
    const letter=/^[A-J]$/.test(visible)?visible:/^[A-J]$/.test(attr)?attr:String.fromCharCode(65+i);
    const dedicated=row.querySelector('.after, .option-content, .option-text');
    let text=dedicated?cleanText(dedicated.textContent):textWithout(row,'[class*="num_option"],.option-letter,input,script,style');
    if(!marker)text=text.replace(new RegExp('^'+letter+'[.．、:：)）\\s]+','i'),'');
    const missingImages=[...row.querySelectorAll('img')].filter(img=>!img.alt?.trim());
    if(!text)text=[...row.querySelectorAll('img[alt]')].map(img=>cleanText(img.alt)).join(' ');
    return {letter,text,row,marker,input:row.querySelector('input[type="radio"],input[type="checkbox"]'),hasImage:missingImages.length>0};
  });
  const fields=editableFields(element);
  let type=typeFromLabel(typeHint,options.length,fields.length);
  if(!/单选|多选|判断/.test(typeHint)&&options.length===2&&options.every(o=>truthValue(o.text)!==null))type='judge';
  if(!/单选|多选|判断/.test(typeHint)&&options.some(o=>o.input?.type==='checkbox'))type='multiple';
  const warnings=[];
  if(/[\ue000-\uf8ff\ufffd]/u.test(title+options.map(o=>o.text).join('')))warnings.push('文本含私用区或替换字符，需核对题干');
  if(titleNode.matches('.font-cxsecret')||titleNode.querySelector('.font-cxsecret')||titleNode.closest('.font-cxsecret')||/cxsecret/i.test(titleNode.ownerDocument.defaultView.getComputedStyle(titleNode).fontFamily))warnings.push('题目使用自定义字体，需确认预览文字');
  if([...titleNode.querySelectorAll('img')].some(img=>!img.alt?.trim())||options.some(o=>o.hasImage))warnings.push('包含未识别图片，不支持纯文本自动处理');
  if(['single','multiple','judge'].includes(type)&&(options.length<2||options.some(o=>!o.text)||new Set(options.map(o=>o.letter)).size!==options.length))warnings.push('选项读取不完整或字母重复');
  if(['text','blank'].includes(type)&&!fields.length)warnings.push('未找到可编辑输入区');
  const q={index:index+1,type,title,options,fields,blankCount:fields.length,element,warnings};
  q.key=questionKey(q);
  return q;
}
export function scanQuestions(doc=document) { const seen=new Set(); function collect(d) { if(!d||seen.has(d))return []; seen.add(d); let elements=[]; for(const selector of CONTAINERS) { const matches=[...d.querySelectorAll(selector)].filter(el=>!hidden(el)&&el.querySelector(TITLE)); if(matches.length){elements=matches;break;} } elements=elements.filter(el=>!elements.some(other=>other!==el&&el.contains(other)&&other.querySelector(TITLE))); const out=elements.map(extractQuestion).filter(Boolean); for(const frame of d.querySelectorAll('iframe')) { if(hidden(frame))continue; try { if(frame.contentDocument)out.push(...collect(frame.contentDocument)); } catch(e) {} } return out; } const questions=collect(doc); questions.forEach((q,i)=>q.index=i+1); return questions; }
export function selectedLetters(q) {
  return q.options.filter(o=>{
    if(o.input?.checked)return true;
    if(o.row.getAttribute('aria-checked')==='true'||o.row.getAttribute('aria-selected')==='true')return true;
    return [o.row,o.marker,...o.row.querySelectorAll('[class]')].filter(Boolean).some(node=>SELECTED_CLASSES.some(c=>node.classList.contains(c)));
  }).map(o=>o.letter).sort();
}
export function isAnswered(q) {
  if(selectedLetters(q).length)return true;
  if(q.fields.some(f=>cleanText('value' in f?f.value:f.textContent)))return true;
  // A hidden answer is read for detecting existing work only; never written directly.
  return [...q.element.querySelectorAll('input[type="hidden"]')].some(input=>/^(?:answer|answers)(?!type)/i.test(input.name||input.id)&&cleanText(input.value));
}
function stillCurrent(q) {
  if(!q.element.isConnected)throw new Error('题目节点已被页面替换，请重新扫描。');
  const fresh=extractQuestion(q.element,q.index-1);
  if(!fresh||fresh.key!==q.key)throw new Error('题干或选项发生变化，已取消回填。');
}
const wait=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(new Error('已停止。'));
  const onAbort=()=>{clearTimeout(timer);reject(new Error('已停止。'));};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',onAbort);resolve();},ms);
  signal?.addEventListener('abort',onAbort,{once:true});
});
export const abortableWait=wait;
function clickOption(option) {
  const target=option.input??option.marker??option.row;
  if(target.disabled||target.getAttribute('aria-disabled')==='true')throw new Error('答案选项已禁用，页面可能只读。');
  // Exactly one normal DOM click. Do not forge trusted events or alter hidden answers.
  target.click();
}
function selectedExactly(q,letters) {return JSON.stringify(selectedLetters(q))===JSON.stringify([...letters].sort());}
export async function fillAnswer(q,answer,{signal,overwrite=false,verifyDelay=100}={}) {
  if(signal?.aborted)throw new Error('已停止。');
  stillCurrent(q);
  if(!overwrite&&isAnswered(q))return {status:'skipped',message:'该题已有作答，未覆盖。'};
  if(answer.kind==='choice') {
    if(!answer.letters.length||answer.letters.some(l=>!q.options.some(o=>o.letter===l))||(q.type!=='multiple'&&answer.letters.length!==1))throw new Error('答案与当前选项不匹配。');
    if(q.type==='multiple') {
      for(const o of q.options) {
        if(signal?.aborted)throw new Error('已停止。');
        stillCurrent(q);
        const has=selectedLetters(q).includes(o.letter),want=answer.letters.includes(o.letter);
        if(has!==want) {clickOption(o);await wait(verifyDelay,signal);}
      }
    } else {
      const o=q.options.find(o=>o.letter===answer.letters[0]);
      if(!selectedExactly(q,answer.letters)) {clickOption(o);await wait(verifyDelay,signal);}
    }
    stillCurrent(q);
    if(!selectedExactly(q,answer.letters))throw new Error('点击后未读到预期选中状态；请导出结构诊断，未标记为成功。');
    return {status:'filled',message:'已回填，页面选中状态已核对。'};
  }
  if(answer.kind!=='text'||answer.texts.length!==q.fields.length)throw new Error('文字答案数量与输入区不匹配。');
  for(let i=0;i<q.fields.length;i++) {
    if(signal?.aborted)throw new Error('已停止。');
    const f=q.fields[i],view=f.ownerDocument.defaultView,text=answer.texts[i];
    if(f.disabled||f.readOnly)throw new Error('输入区处于只读状态。');
    if('value' in f) {
      const proto=f.tagName==='TEXTAREA'?view.HTMLTextAreaElement.prototype:view.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(f,text);
    } else f.textContent=text;
    f.dispatchEvent(new view.Event('input',{bubbles:true}));f.dispatchEvent(new view.Event('change',{bubbles:true}));
    await wait(verifyDelay,signal);
    if(('value'in f?f.value:f.textContent)!==text)throw new Error('输入内容被页面还原，未标记为成功。');
  }
  return {status:'filled',message:'已写入输入区；富文本保存状态需在官方页面核对。'};
}
export function diagnostics(doc,questions) {
  const sample=questions.slice(0,2).map(q=>({type:q.type,optionCount:q.options.length,blankCount:q.blankCount,warnings:q.warnings,container:{tag:q.element.tagName,classes:q.element.className},options:q.options.map(o=>({letter:o.letter,tag:o.row.tagName,classes:o.row.className,markerClasses:o.marker?.className??'',inputType:o.input?.type??'',selected:selectedLetters(q).includes(o.letter)}))}));
  return {version:1,pathname:doc.location.pathname,questionCount:questions.length,optionCount:questions.reduce((n,q)=>n+q.options.length,0),iframeCount:doc.querySelectorAll('iframe').length,sample};
}
export async function captureQuestionImage(q) {
  const d=q.element.ownerDocument, title=q.element.querySelector(TITLE);
  if(!title) throw new Error('未找到题干');
  const nodes=[title,...q.options.map(o=>o.row.querySelector('.after,.option-content,.option-text')||o.row)];
  if(nodes.some(n=>n.matches('svg,math,canvas')||n.querySelector('svg,math,canvas'))) throw new Error('含图片或公式，请手动校对');
  await d.fonts?.ready;
  const c=d.createElement('canvas'); c.width=1200; c.height=4000;
  const ctx=c.getContext('2d'); if(!ctx) throw new Error('无法创建画布');
  ctx.fillStyle='white'; ctx.fillRect(0,0,c.width,c.height); ctx.fillStyle='black';
  let x=24,y=38;
  const line=()=>{x=24; y+=42; if(y>3950) throw new Error('题目过长');};
  const put=(s,font)=>{ctx.font=font; for(const ch of s.replace(/\s+/g,' ')){const w=ctx.measureText(ch).width; if(x+w>1170)line(); ctx.fillText(ch,x,y); x+=w;}};
  const walk=n=>{if(n.nodeType===1&&n.tagName==='IMG'){if(hidden(n,true))return; if(!n.complete||!n.naturalWidth)throw new Error('图片尚未加载'); if(x>24)line(); const iw=Math.min(1120,n.naturalWidth),ih=Math.ceil(n.naturalHeight*iw/n.naturalWidth); if(y+ih>3950)throw new Error('图片过大'); ctx.drawImage(n,24,y,iw,ih); y+=ih; line(); return;} if(n.nodeType===3){const p=n.parentElement; if(p){const st=d.defaultView.getComputedStyle(p); put(n.nodeValue,'28px '+st.fontFamily);} return;} if(n.nodeType!==1||n.matches('script,style,input,button,.colorShallow,.newZy_Title,.cha-status,[class*="num_option"],.option-letter')||hidden(n,true))return; const bg=d.defaultView.getComputedStyle(n).backgroundImage;if(bg&&bg!=='none')throw new Error('题目含背景图，无法完整捕获，请手动校对');for(const child of n.childNodes)walk(child);};
  nodes.forEach((n,i)=>{if(i)line(); put(i?'选项 '+q.options[i-1].letter+'：':'题干：','28px sans-serif'); walk(n); line();});
  const out=d.createElement('canvas'); out.width=c.width; out.height=Math.min(c.height,y+8); const outCtx=out.getContext('2d'); if(!outCtx)throw new Error('无法创建画布'); outCtx.drawImage(c,0,0);
  return out.toDataURL('image/png');
}