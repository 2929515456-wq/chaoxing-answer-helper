## 知习 · 学习通题目识别与回填 v1.0.1

读取当前作业页题目，调用自备的 OpenAI 兼容模型 API，回填答案并核对页面选中状态。

### 安装

安装 Tampermonkey 后，下载 `chaoxing-answer-helper.user.js` 并导入。无需本地服务器、Node 或 Python。

### 本版

- 新增完整安装、运行、第三方 API 接入与隐私说明。
- 提供 GitHub 安装与更新元数据，以及脚本托管平台版本。
- 发布可阅读、非压缩的独立脚本。
- 非 JSON / HTML 响应显示实际请求地址，并停止整批重复请求。
- 补充 4SAPI `/v1` 配置示例和常见接口错误排查。

API Key 默认不保存；需自备服务商接口，可能产生服务费用。脚本不自动交卷。模拟页与模拟 API 已完成流程测试，真实账号、学校页面版本与模型服务仍需自行核验。

说明文档：https://github.com/2929515456-wq/chaoxing-answer-helper#readme
