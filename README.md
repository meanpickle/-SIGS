# 看山伴老

[进入公网双屏体验](https://kanshanforold.ccwu.cc/review-demo/)

看山伴老为长辈和家人提供一间双屏陪伴室。体验包含刘看山客厅动画、节目播放、问答、查资料和家人端联动。公网演示使用示例家庭，记录在当前页面中保留。求助按钮用于演示联动。

## 源码与发布

- `frontend/src/` 保存双屏应用源码。
- `docs/review-demo/` 保存 GitHub Pages 使用的构建产物。域名首页由 `docs/index.html` 跳转到双屏体验。
- `docs/room/` 保存客厅动画源码及素材。`docs/media/`、`docs/programs.json` 和 `docs/kanshan-greeting.wav` 分别保存公开节目、目录和问候录音。
- `hosting/replies/` 保存公网 API 的部署源码和说明。[部署与验收说明](hosting/replies/REVIEW-DEMO.md)
- [录音、模型来源与授权](资料/录音与模型来源.md) · [第三方许可](资料/第三方许可)

在 `frontend/` 安装依赖并重新构建。

```sh
npm ci
npm run build
```

将更新后的 `docs/review-demo/` 随源码提交，GitHub Pages 从 `main` 分支的 `docs/` 目录发布。在本地预览静态页面时，从仓库根目录用 HTTP 服务托管整个 `docs/`。在线问答和搜索由独立的 Cloudflare 后端提供，接口允许的来源由该后端配置。
