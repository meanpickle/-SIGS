# 看山伴老公网双屏演示

## 构建与发布

1. 在 `frontend/` 运行 `npm ci` 和 `node build-public-demo.mjs`。将生成的 `docs/review-demo/` 随源码提交。应用会复用现有 `docs/media/` 以及站点根路径下的固定问候录音。
2. 将 `hosting/replies/worker/index.mjs` 部署到现有的 `kanshan-replies` Worker。保留现有 D1 绑定、Secrets 和 Wrangler 兼容标志。线上页面的 API 默认使用 `kanshan-companion-api.pages.dev`，该入口通过服务绑定转发至 Worker。
3. 在 Worker 中设置 `REVIEW_ACCESS_CODE` Secret。使用独立生成的高熵体验码，通过评审材料私下交付。每个入口的请求次数按北京时间每天重置，公开和评审分别计数。
4. 如需指定知乎直答，设置 `REPLY_PROVIDER=zhihu`，并验证已有 `ZHIHU_ACCESS_SECRET` 同时具备直答和所需搜索权限。原配置有 `GLM_API_KEY` 且省略 `REPLY_PROVIDER` 时继续使用 GLM 问答，搜索仍走知乎。
5. 使用团队音色时，设置团队合成服务的 HTTPS 地址 `COSYVOICE_URL`，需要鉴权时配置 `COSYVOICE_TOKEN` Secret。用一条新回答验证合成的 WAV。单独启用百炼默认音色时，团队音色验收仍需实际核对所选 `DASHSCOPE_COSYVOICE_VOICE`。
6. 公开问答默认每天 100 次。可用 `PUBLIC_REPLY_LIMIT` 调整，也可单独配置 `PUBLIC_SEARCH_LIMIT`、`PUBLIC_SPEECH_LIMIT` 和对应的 `REVIEW_REPLY_LIMIT`、`REVIEW_SEARCH_LIMIT`、`REVIEW_SPEECH_LIMIT`。Worker 计数独立，上游账户仍可能共享额度。若评委需要可保证的容量，应在供应侧预留额度。
7. 将 `docs/review-demo/` 发布到 GitHub Pages 后，先从独立浏览器验证 `https://kanshanforold.ccwu.cc/review-demo/`。通过验收再把知乎 AI Works 的「体验」入口指向该路径，并将同一路径和体验码写入评审材料。

## 交付验收

- 从 Pages API 的 `/health` 确认 `ready`、`searchReady`、`reviewReady`，并核对预期的 `replyProvider`、`speechProvider`。团队网关应返回 `teamSpeech: true`。
- 在公开模式问一个新问题，核对文字回复和 WAV 播放，再用知乎站内、全网两种范围查资料。
- 在另一浏览器打开评审链接并应用体验码，确认问答、查询及朗读走评审额度。评审额度与公开额度的隔离也可通过 Worker 的自动化测试验证，线上无需耗尽公开槽位。
- 点演示求助，在家人端依次接手、标记完成，确认另一独立窗口没有这条记录。用「分享示例故事」检查家人端和人生故事页。当前公网版本在当前页面内演示双屏，无账号和长期家庭数据。
