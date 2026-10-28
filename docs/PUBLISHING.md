# 分发与平台发布

Tampermonkey（油猴）是脚本管理器，脚本可通过 GitHub、Greasy Fork、OpenUserJS 等来源安装。拥有 GitHub 连接不等于已经登录其他脚本托管网站。

## 分发文件

| 文件 | 用途 |
| --- | --- |
| `chaoxing-answer-helper.user.js` | GitHub 安装版，带 GitHub 下载与更新地址 |
| `chaoxing-answer-helper.meta.js` | 管理器检查版本用元数据 |
| `platforms/chaoxing-answer-helper.greasyfork.user.js` | Greasy Fork 发布版，由该平台管理更新地址 |
| `platforms/chaoxing-answer-helper.openuserjs.user.js` | OpenUserJS 发布版，由该平台管理更新地址 |

各版本功能代码一致，不包含动态加载器或压缩/混淆逻辑。平台版本保留相同脚本名称、namespace 和版本号。避免同时安装多个副本。

## Greasy Fork

1. 在 [Greasy Fork](https://greasyfork.org/zh-CN)登录发布者账户。
2. 进入发布脚本页面，上传或粘贴 `platforms/chaoxing-answer-helper.greasyfork.user.js` 的完整代码。
3. 语言选择简体中文，类型选择用户脚本，许可为 MIT。
4. 将 [平台介绍文案](PLATFORM-DESCRIPTION.zh-CN.md)复制到详细说明。无需修改为作者收费接口或添加外链下载引导。
5. 检查平台解析出的名称、版本、适用站点与权限后提交。
6. 取得脚本页面和安装 URL 后再记录发布成功；本仓库不预设或编造平台脚本 ID。

若账号支持从远程 URL 同步，可使用仓库中对应平台版本的 Raw 地址；仍需要先在该平台登录并创建脚本。不要把 GitHub 主脚本的外部更新地址强行覆盖到平台分发版本。

## OpenUserJS

1. 登录 [OpenUserJS](https://openuserjs.org/)自己的账号或已关联的登录方式。
2. 使用新建脚本/导入入口，提交 `platforms/chaoxing-answer-helper.openuserjs.user.js`。
3. 保留 MIT 许可和作者信息，附上 [平台介绍文案](PLATFORM-DESCRIPTION.zh-CN.md)。
4. 如果使用 GitHub 导入或同步，以 OpenUserJS 的账号授权与同步配置为准。
5. 取得实际脚本页面和安装 URL 后再标记发布成功。

新增第三方账户、OAuth 权限或验证码需由账户所有者完成。不要共享登录密码、Cookie 或 API 密钥来发布脚本。

## 发布状态

GitHub 官方源码仓库：[2929515456-wq/chaoxing-answer-helper](https://github.com/2929515456-wq/chaoxing-answer-helper)。安装文件和校验值见 [Releases](https://github.com/2929515456-wq/chaoxing-answer-helper/releases)。

Greasy Fork 和 OpenUserJS 的浏览器发布入口访问持续超时，尚未取得发布成功页面。相应分发文件和说明已备好，**待网站可访问并完成账户登录后提交**。这些待提交文件不代表已经上架。

## 更新流程

1. 同时更新 `package.json` 与 `src/core.mjs` 中的版本。
2. `npm ci --ignore-scripts`，运行 `npm run build` 和 `npm test`。
3. 提交源码、主脚本、元数据及两份平台分发文件。
4. 发布 GitHub Release；在已成功上架的平台同步相同版本。
5. 用实际发布页核对版本与安装链接，避免把本地文件或草稿当成发布结果。
