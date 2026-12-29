import { apiError } from './core.mjs';

export function gmRequest({endpoint,apiKey,request,signal,timeout=90000}) {
  if (typeof apiKey !== 'string' || /[^\x21-\x7e]/.test(apiKey)) throw new Error('API Key 含空白或非 ASCII 字符，请重新粘贴；请求未发送。');
  return new Promise((resolve,reject)=>{
    let xhr,settled=false;
    const finish=(fn,value)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',abort);fn(value);};
    const abort=()=>{finish(reject,new Error('请求已停止。'));xhr?.abort();};
    if(signal?.aborted)return reject(new Error('请求已停止。'));
    signal?.addEventListener('abort',abort,{once:true});
    try {
      xhr=GM_xmlhttpRequest({method:'POST',url:endpoint,anonymous:true,redirect:'error',timeout,
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${apiKey}`},data:JSON.stringify(request),
        onload:response=>{
          if(response.status<200||response.status>=300) {
            const err=new Error(apiError(response.status,response.responseText,apiKey));err.status=response.status;return finish(reject,err);
          }
          if(response.finalUrl&&new URL(response.finalUrl).origin!==new URL(endpoint).origin)return finish(reject,new Error('API 重定向到另一域名，请填写服务商最终地址。'));
          if(response.responseText.length>4*1024*1024)return finish(reject,new Error('API 响应超过 4 MB。'));
          try{
            const data=JSON.parse(response.responseText);
            if(data?.error){const error=new Error(apiError(response.status,response.responseText,apiKey));error.configuration=true;return finish(reject,error);}
            finish(resolve,data);
          }catch{
            const html=/^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(response.responseText);
            const error=new Error(html
              ? `API 返回了 HTML 网页，未取得 JSON。请求地址：${endpoint}。请检查接口路径（部分服务需 /v1），或服务商网关是否返回验证页面。`
              : `API 返回的不是 JSON。请求地址：${endpoint}。请检查接口地址与非流式 Chat Completions 支持情况。`);
            error.configuration=true;finish(reject,error);
          }
        },
        onerror:()=>finish(reject,new Error('API 网络请求失败：检查地址、网络和脚本管理器的域名访问权限。')),
        ontimeout:()=>finish(reject,new Error('API 请求超时，请手动重试或调高超时。')),
        onabort:()=>finish(reject,new Error('请求已停止。'))
      });
    } catch(error) {finish(reject,error);}
  });
}
