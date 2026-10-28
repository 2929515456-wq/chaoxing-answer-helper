# 知习 · 学习通题目识别与回填

读取当前作业页题目，调用你自行配置的 OpenAI 兼容模型 API，取得答案后回填，并核对页面是否出现预期选中状态。支持单选、多选、判断及普通文字输入区。

## 使用方法

1. 安装本脚本，刷新学习通作业页面，打开右下角“知习”。
2. 填写 Base URL、完整模型名和 API Key，点击“保存并测试 API”。
3. 核对题目预览，先选一道题试运行，确认效果后再批量处理。
4. 可取消自动回填，先查看模型答案和解析，再逐题回填。
5. 在官方页面核对答案和保存状态。脚本不点击保存或交卷，但回填可能触发页面自身的自动保存。

## 自行接入 API

使用 HTTPS、Bearer Key 鉴权、非流式 Chat Completions JSON 的服务均可自行配置。脚本在 Base URL 后补 `/chat/completions`，不猜测服务商是否需要 `/v1`。

- DeepSeek 官方示例：`https://api.deepseek.com`。
- 通义千问北京地域示例：`https://dashscope.aliyuncs.com/compatible-mode/v1`。
- 4SAPI 兼容地址示例：`https://4sapi.com/v1`。
- 模型名从你所用服务商后台复制完整 ID，密钥也必须属于同一服务商及对应地域/分组。

完整说明：[第三方 API 接入](https://github.com/2929515456-wq/chaoxing-answer-helper/blob/main/docs/API.md)。列举服务商仅说明配置，不代表推荐或合作。

## 隐私与费用

脚本免费开源，但需要自备模型 API，调用可能产生服务商费用。没有作者收费接口、广告、推荐分成、统计追踪或远程功能代码加载。

API Key 默认只存在当前页面内存；只有主动选择“记住密钥”时才保存到脚本管理器存储。题干和选项只在主动运行后发往你配置的 API。脚本不读取或转发学习通 Cookie、密码或学号。

## 使用限制

优先适配新版 `dowork` 作业页，兼容部分旧版题目结构。不自动翻页，不跨域读取 iframe，不含 OCR、字体解密、刷课、自动交卷或检测规避功能。图片题和部分富文本编辑器需手动处理。

模型答案可能错误，选中状态核验不等于答案正确或服务器已保存。模拟页测试已完成，真实账号、模型与学校页面版本仍需自行验证。请在允许使用辅助工具的授权学习场景中使用。

[完整使用说明](https://github.com/2929515456-wq/chaoxing-answer-helper/blob/main/docs/USAGE.md) · [隐私说明](https://github.com/2929515456-wq/chaoxing-answer-helper/blob/main/docs/PRIVACY.md) · [源码与反馈](https://github.com/2929515456-wq/chaoxing-answer-helper)
