# 看山伴老公网问答

GitHub Pages 的 `docs/chat.js` 调用 ChatGPT Sites 上的问答后端。`worker/index.mjs` 只发送本次公开问题到知乎直答。D1 只记录北京时间每日的调用次数，公开站点每天最多发出两次请求。

在 Sites 的运行环境中创建 Secret `ZHIHU_ACCESS_SECRET`，为 Worker 绑定 `DB` 并部署。迁移在 `drizzle/`，运行 `node build.mjs` 得到 Worker 构建产物。
