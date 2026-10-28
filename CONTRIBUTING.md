# 贡献与问题反馈

先阅读 [使用说明](docs/USAGE.md)和 [API 排错](docs/API.md)。反馈页面适配问题时，提供版本、浏览器、管理器、简短日志与脱敏结构诊断。请勿提交真实密钥、Cookie、完整作业链接或个人身份信息。

```sh
npm ci --ignore-scripts
npm run build
npm test
```

修改 `src/` 后重新构建并提交生成的主脚本、元数据与平台版本。不同平台的功能代码应一致。版本号以 `package.json` 和 `src/core.mjs` 为准，两者须保持一致。

保持代码可读，不混淆和压缩，不加入远程功能代码加载、隐蔽数据上传或与描述不符的功能。
