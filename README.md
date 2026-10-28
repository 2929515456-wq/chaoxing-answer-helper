# 知习 · 学习通题目识别与回填

在学习通作业页读取题目，调用**你自己的 OpenAI 兼容 API**，取得答案后回填并核对页面选中状态。

[安装脚本](https://raw.githubusercontent.com/2929515456-wq/chaoxing-answer-helper/main/chaoxing-answer-helper.user.js) · [下载发行版](https://github.com/2929515456-wq/chaoxing-answer-helper/releases/latest) · [使用说明](docs/USAGE.md) · [第三方 API 接入](docs/API.md) · [隐私说明](docs/PRIVACY.md) · [反馈问题](https://github.com/2929515456-wq/chaoxing-answer-helper/issues)

脚本本身免费、开源，无作者收费接口。模型调用可能产生服务商费用，需自行开通模型并提供有效密钥。脚本不附带题库或 API Key。

## 快速开始

1. 在桌面浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)，按管理器提示启用用户脚本运行权限。
2. 点击上方“安装脚本”，在管理器安装页确认安装。没有弹出安装页时，可从发行版下载 `.user.js`，再导入管理器。
3. 打开已登录的学习通作业页，刷新页面，点击右下角“知习”。
4. 填写 **Base URL / 模型名 / API Key**，点击“保存并测试 API”。
5. 核对题目预览，先选一道题，点击“识别 → 回答 → 回填”。确认效果后再批量处理。
6. 在官方页面核对答案和保存状态。脚本不点击“暂时保存”或“交卷”，但回填可能触发页面自身的自动保存。

普通用户只需安装 `.user.js`，不需要 Node、Python、本地服务或下载整个源码仓库。

## 接入自己的 API

任何提供 **HTTPS + Bearer Key + 非流式 Chat Completions JSON** 的兼容服务均可自行配置，详情见 [第三方 API 接入说明](docs/API.md)。当前不支持 Anthropic `/messages`、Responses API、自定义鉴权请求头或本机 HTTP/Ollama 接口。

| 服务示例 | Base URL | 模型名 |
| --- | --- | --- |
| DeepSeek 官方 | `https://api.deepseek.com` | 示例 `deepseek-flash`，以控制台为准 |
| 通义千问北京地域 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 填写已开通的 Qwen 模型 ID |
| 4SAPI 等兼容服务 | 例如 `https://4sapi.com/v1` | 从该服务商后台复制完整模型 ID |
| 自建兼容网关 | `https://your-gateway.example/v1` | 网关已启用的模型 ID |

脚本会补上 `/chat/completions`；填写完整端点时不会重复追加。不同服务商的路径和模型 ID 可能不同，以上列举不构成服务质量或可用性保证。

**默认不保存 API Key。** 只有主动勾选“记住密钥”后才写入脚本管理器存储；清除密钥按钮会同时清除保存的密钥与当前页面内存值。详见 [隐私与权限](docs/PRIVACY.md)。

## 功能

- 当前页自动识别题干和选项，按勾选题目串行请求模型。
- 支持单选、多选、判断，以及可访问的普通文字输入区。
- 默认取得答案后回填；也可先只获取答案，再逐题回填。
- 默认跳过已作答题目，手动覆盖时提示确认。
- 判断题按实际选项文字匹配，不假定 A 一定代表“正确”。
- 回填后核对页面状态；未读到预期状态会报错，不把单纯点击视为成功。
- 模型自报把握低于 65% 时仅显示答案。该数字不是校准后的正确率。
- 可取消正在处理的请求；接口鉴权、额度、限流或非 JSON 配置错误会停止本批。
- 支持导出本次答案和不含题目正文的结构诊断。
- 无外部运行依赖、动态代码下载、广告或统计追踪。

## 适配范围与限制

优先适配新版 `/mooc-ans/mooc2/work/dowork` 页面中的 `.questionLi`、`.mark_name`、`.answerBg`，兼容部分旧版 `TiMu / Zy_TItle / Zy_ulTop` 结构。

- 不自动翻页，不跨域读取 iframe；请在实际包含题目的作业文档中运行。
- 图片、字体乱码和部分学校定制富文本编辑器无法自动处理。自定义字体题目应先核对预览。
- 题干或选项在模型请求期间变化时，会取消该题回填。
- 模型答案需人工核验；页面选中状态不代表服务器已经保存。
- 没有刷课、伪造学习时长、自动交卷、伪造可信事件或绕过平台检测的功能。

请在获得授权、允许使用辅助工具的学习场景使用，并遵守课程和平台要求。

## 验证与截图

使用本地模拟页和模拟 API 验证了“8 题 / 26 选项”的完整读取、回答、回填流程，以及多选切换、判断题反序、停止、已有答案保护和错误处理。模拟页浏览器验证也已完成。

**没有在发布者真实登录页面和真实付费模型密钥上完成端到端验证，不保证所有学校或页面版本兼容。** 第一次安装请先测试 API 和一道题。完整检查以 `npm test` 的实际结果及仓库 CI 为准。

![本地模拟回填演示；API 是测试桩，不是真实作答准确率](browser-demo.jpg)

## 开发

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run demo
```

本地演示：`http://127.0.0.1:8792`。仅使用模拟 API，不连接真实学习通或模型服务。按 Ctrl+C 停止演示服务。

`src/` 是源代码；构建生成可阅读、非压缩的单文件脚本与 `.meta.js`。`platforms/` 中的版本不含 GitHub 更新地址，供脚本托管平台管理自身更新。它们的功能代码相同。平台发布方式和实际发布状态见 [发布说明](docs/PUBLISHING.md)。

## 许可与参考

[MIT](LICENSE) · Copyright © 2026 2929515456-wq

页面结构信息参考 [ArtLjn/chaoxing-qa](https://github.com/ArtLjn/chaoxing-qa/blob/main/content.js)。本项目独立实现，没有复制该仓库源文件。jsdom 和 Prettier 仅为开发依赖，遵循各自许可证。
