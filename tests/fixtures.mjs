export function modernQuestion(number,{type='单选题',options=['第一项','第二项','第三项','第四项'],native=false,shuffledData=false,answered=''}={}) {
  return `<div class="questionLi" id="question${number}"><h3 class="mark_name">${number}. <span class="colorShallow">(${type})</span>测试题目 ${number}：请选择恰当的选项。</h3><div class="stem_answer">${options.map((text,i)=>`<div class="answerBg"><span class="num_option ${answered===String.fromCharCode(65+i)?'check_answer':''}" data="${shuffledData?String.fromCharCode(65+options.length-1-i):String.fromCharCode(65+i)}">${String.fromCharCode(65+i)}</span>${native?`<input type="${type==='多选题'?'checkbox':'radio'}" name="choice${number}" value="${String.fromCharCode(65+i)}" ${answered===String.fromCharCode(65+i)?'checked':''}>`:''}<div class="after">${text}</div></div>`).join('')}</div><input type="hidden" name="answer${number}" value="${answered}"></div>`;
}
export function eightQuestionPage() {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>本地适配测试 · 非学习通</title></head><body><h1>本地模拟作业页 · 8 题 / 26 选项</h1><p>所有 API 响应均为测试桩，不会访问真实学习通或模型服务。</p>'+Array.from({length:5},(_,i)=>modernQuestion(i+1,{shuffledData:true})).join('')+Array.from({length:3},(_,i)=>modernQuestion(i+6,{type:'判断题',options:['错误','正确']})).join('')+'<button id="save">暂时保存（测试按钮）</button><button id="submit">提交（测试按钮）</button></body></html>';
}
export function installModernHandlers(doc,{clicks=[],trustedOnly=false}={}) {
  for(const el of doc.querySelectorAll('.questionLi')) {
    for(const row of el.querySelectorAll('.answerBg'))row.addEventListener('click',event=>{
      clicks.push(row);if(trustedOnly&&!event.isTrusted)return;
      const marker=row.querySelector('.num_option');
      const type=el.querySelector('.colorShallow').textContent;
      if(!type.includes('多选'))el.querySelectorAll('.num_option').forEach(m=>m.classList.remove('check_answer'));
      marker.classList.toggle('check_answer');
      el.querySelector('input[type=hidden]').value=[...el.querySelectorAll('.num_option.check_answer')].map(m=>m.textContent.trim()).sort().join('');
    });
  }
  return clicks;
}
