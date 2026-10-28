import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { format } from 'prettier';

const base = new URL('./', import.meta.url);
const get = (name) => readFile(new URL('src/' + name, base), 'utf8');
const strip = (text) => text.replace(/^import .*?;\r?\n/gm, '').replace(/^export /gm, '');
const config = JSON.parse(await readFile(new URL('.prettierrc.json', base), 'utf8'));
const pkg = JSON.parse(await readFile(new URL('package.json', base), 'utf8'));
const parts = [];
for (const file of ['core.mjs', 'adapter.mjs', 'transport.mjs']) parts.push(strip(await get(file)));
const css = await get('panel.css');
parts.push(strip(await get('panel.mjs')).replace("/*__CSS__*/''", () => JSON.stringify(css)));
const project = 'https://github.com/2929515456-wq/chaoxing-answer-helper';
const raw = 'https://raw.githubusercontent.com/2929515456-wq/chaoxing-answer-helper/main';
const header = `// ==UserScript==
// @name         知习 · 学习通题目识别与回填
// @name:zh-CN   知习 · 学习通题目识别与回填
// @name:en      Zhixi · Chaoxing AI Answer Helper
// @namespace    studyflow.chaoxing-answer-helper
// @version      ${pkg.version}
// @description  识别当前作业页题目，调用自有 OpenAI 兼容 API 后回填；核对选中状态，不自动交卷。需自备 API 服务，可能产生服务商费用。
// @description:zh-CN 识别当前作业页题目，调用自有 OpenAI 兼容 API 后回填；核对选中状态，不自动交卷。需自备 API 服务，可能产生服务商费用。
// @description:en Extract questions, call your own OpenAI-compatible API, and fill answers with state checks. No automatic submission. Provider fees may apply.
// @author       2929515456-wq
// @copyright    2026, 2929515456-wq
// @license      MIT
// @homepageURL  ${project}
// @supportURL   ${project}/issues
// @downloadURL  ${raw}/chaoxing-answer-helper.user.js
// @updateURL    ${raw}/chaoxing-answer-helper.meta.js
// @match        https://*.chaoxing.com/*
// @match        https://*.chaoxing.cn/*
// @match        https://*.xueyinonline.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      api.deepseek.com
// @connect      dashscope.aliyuncs.com
// @connect      dashscope-intl.aliyuncs.com
// @connect      maas.aliyuncs.com
// @connect      api.siliconflow.cn
// @connect      openrouter.ai
// @connect      4sapi.com
// @connect      *
// @run-at       document-idle
// @sandbox      DOM
// @noframes
// ==/UserScript==
`;
const body = await format(
  "(()=>{\n'use strict';\n" + parts.join('\n') + "\nconst helper=mountHelper();\nif(helper)GM_registerMenuCommand('打开知习题目助手',()=>helper.open());\n})();\n",
  { ...config, parser: 'babel' },
);
await writeFile(new URL('chaoxing-answer-helper.user.js', base), header + '\n' + body);
await writeFile(new URL('chaoxing-answer-helper.meta.js', base), header);
await mkdir(new URL('platforms/', base), { recursive: true });
// Let each userscript host manage its own install/update URLs.
const platformHeader = header.replace(/^\/\/ @(?:downloadURL|updateURL).*\n/gm, '');
for (const site of ['greasyfork', 'openuserjs']) {
  await writeFile(new URL(`platforms/chaoxing-answer-helper.${site}.user.js`, base), platformHeader + '\n' + body);
}
console.log(`Built readable userscripts v${pkg.version}: GitHub, Greasy Fork, OpenUserJS.`);
