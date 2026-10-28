# 自行接入第三方 API

脚本使用非流式 Chat Completions 协议。它不绑定某个收费题库，不需要把密钥交给作者；你可以选择提供兼容协议的模型厂商或自建 HTTPS 网关。

## 必需条件

- HTTPS 接口，标准 443 端口。
- `Authorization: Bearer <API Key>` 鉴权。
- `POST /chat/completions`，接受 `model`、`messages`、`stream:false`、`max_tokens`。
- 响应是 JSON，并有 `choices[0].message.content` 文本。
- 模型可返回包含 `answer` 的 JSON 对象，供脚本严格匹配当前题目。

当前不支持本机 HTTP 服务、非标准端口、Anthropic `/messages`、OpenAI Responses API、OAuth 网页登录态或自定义鉴权请求头。服务商只支持这些协议时，需要你自己的兼容网关转换。

## 填写三个字段

### Base URL

先看服务商的模型详情页。脚本只补 `/chat/completions`，不会猜测服务商需要的 `/v1` 或业务前缀。

| 你填的值 | 脚本最终请求 |
| --- | --- |
| `https://api.deepseek.com` | `https://api.deepseek.com/chat/completions` |
| `https://4sapi.com/v1` | `https://4sapi.com/v1/chat/completions` |
| `https://dashscope.aliyuncs.com/compatible-mode/v1` | `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` |
| `https://gateway.example/v1/chat/completions` | 保持不变，不重复追加 |

以 4SAPI 为例，文档中的常见兼容地址为 `https://4sapi.com/v1`。仅填 `https://4sapi.com` 会请求 `/chat/completions`，部分路由可能返回网站 HTML 而非 API JSON。以该服务商当前模型详情中的路径为准。日志会显示实际请求地址，便于核对。

### 模型名称

从**你使用的服务商**后台复制完整模型 ID。中转平台模型别名可能与原厂不同；不要根据网页显示标题或其他厂商示例猜测。密钥分组、模型权限和地域也须匹配。

### API Key

只填写服务商创建的模型 API Key，不包含 `Bearer ` 前缀。脚本会自动添加该前缀。不要使用学习通凭据或浏览器 Cookie。

## 从零接入流程

1. 在服务商控制台确认目标模型支持 Chat Completions。
2. 取得 Base URL、完整模型 ID、有效 API Key，并了解服务商计费。
3. 打开脚本面板填写这三个值。
4. 点击“保存并测试 API”，查看日志。
5. 成功后先以一道题、关闭自动回填的方式确认模型输出。
6. 核对答案与回填适配后再批量使用。

网络请求由脚本管理器的 `GM_xmlhttpRequest` 发送。自定义域名可能需要你在管理器中授予域名访问权限；不需要关闭浏览器安全设置或平台检测。

## 请求和响应示例

以下为协议示意，不包含真实密钥。API Key 放在请求头，不在 URL 或题目文本中。

```http
POST /v1/chat/completions
Content-Type: application/json
Authorization: Bearer YOUR_API_KEY
```

```json
{
  "model": "YOUR_MODEL_ID",
  "stream": false,
  "max_tokens": 4096,
  "messages": [
    { "role": "system", "content": "按指定 JSON 格式返回练习题答案。" },
    { "role": "user", "content": "此处由脚本组织题干、题型与选项。" }
  ]
}
```

选择题的模型正文应为：

```json
{ "answer": ["B"], "explanation": "解题说明", "confidence": 0.9 }
```

多选题使用 `['A', 'C']` 对应的 JSON 字符串数组；判断题使用布尔值；填空和简答题使用与实际输入区数量相同的字符串数组。完整网关响应需包裹为：

```json
{
  "choices": [
    {
      "message": {
        "role": "assistant",
        "content": "{\"answer\":[\"B\"],\"explanation\":\"解题说明\",\"confidence\":0.9}"
      }
    }
  ]
}
```

模型无法确定时可返回 `answer:null`，脚本将跳过回填。脚本不会从长篇解释中随意提取字母当作答案，也不接受含糊数字下标。

## 排错

| 日志或现象 | 检查方向 |
| --- | --- |
| 返回 HTML / 不是 JSON | 核对日志中的实际端点、是否漏了 `/v1`、服务商是否返回网站或网关验证页 |
| HTTP 400 | 模型名、`max_tokens` 和请求协议是否兼容 |
| HTTP 401 | Key 是否有效，是否属于当前服务商 / 地域，是否多填了 `Bearer` |
| HTTP 403 | 密钥分组、模型调用权限或服务商访问限制 |
| HTTP 404 | Base URL 路径和模型 ID 是否存在 |
| HTTP 429 | 服务限流、额度或密钥预算，停止后检查控制台，不要反复批量请求 |
| 网络失败 | 域名、网络和管理器域名权限；无需把模型请求改发给学习通 |
| 超时 | 调高超时、使用较快模型，或减少输出要求 |
| 没有 message.content | 模型/网关响应结构不兼容，或推理输出耗尽上限但没有正文 |
| 模型返回格式不符 | 改用更能遵循结构化指令的模型，或先查看原始结果，不强行回填 |

接口配置错误、401 / 403 / 429 会停止本批；模型答案格式错误按单题报告。测试 API 同样会发起真实模型调用，可能产生费用。

## 官方参考

- [DeepSeek API 文档](https://api-docs.deepseek.com/)
- [阿里云 OpenAI 兼容接口](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)
- [4SAPI 接入说明](https://blog.4sapi.com/blog/4sapi-ai-model-aggregation-api-guide)
- [Tampermonkey API 文档](https://www.tampermonkey.net/documentation.php)

服务商名称仅用于说明配置差异，不构成推荐、合作或对服务安全性与可用性的保证。
