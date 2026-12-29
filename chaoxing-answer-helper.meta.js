// ==UserScript==
// @name         知习 · 学习通题目识别与回填
// @name:zh-CN   知习 · 学习通题目识别与回填
// @name:en      Zhixi · Chaoxing AI Answer Helper
// @namespace    studyflow.chaoxing-answer-helper
// @version      1.1.0-beta.1
// @description  识别当前作业页题目，调用自有 OpenAI 兼容 API 后回填；核对选中状态，不自动交卷。需自备 API 服务，可能产生服务商费用。
// @description:zh-CN 识别当前作业页题目，调用自有 OpenAI 兼容 API 后回填；核对选中状态，不自动交卷。需自备 API 服务，可能产生服务商费用。
// @description:en Extract questions, call your own OpenAI-compatible API, and fill answers with state checks. No automatic submission. Provider fees may apply.
// @author       2929515456-wq
// @copyright    2026, 2929515456-wq
// @license      MIT
// @homepageURL  https://github.com/2929515456-wq/chaoxing-answer-helper
// @supportURL   https://github.com/2929515456-wq/chaoxing-answer-helper/issues
// @downloadURL  https://raw.githubusercontent.com/2929515456-wq/chaoxing-answer-helper/main/chaoxing-answer-helper.user.js
// @updateURL    https://raw.githubusercontent.com/2929515456-wq/chaoxing-answer-helper/main/chaoxing-answer-helper.meta.js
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
