# 看山伴老公网问答

GitHub Pages 的 `docs/chat.js` 调用 ChatGPT Sites 上的问答后端。`worker/index.mjs` 只发送本次公开问题到知乎直答。D1 只记录北京时间每日的调用次数，公开站点每天最多发出两次请求。

在 Sites 的运行环境中创建 Secret `ZHIHU_ACCESS_SECRET`，为 Worker 绑定 `DB` 并部署。迁移在 `drizzle/`，运行 `node build.mjs` 得到 Worker 构建产物。

## 团队语音服务

在生产 Worker 设置 `COSYVOICE_URL` 为团队模型网关的 HTTPS 合成地址。网关接收 `POST {"text":"回答原文"}` 并返回 WAV；需要鉴权时，在生产 Secret 中设置 `COSYVOICE_TOKEN`。模型、参考录音和转写留在运行 CosyVoice 的机器上。将模型绑定在回环地址，通过网关提供 HTTPS 访问。

部署后 `GET /health` 的 `teamSpeech` 表示已配置合成地址。在线问答成功时，`POST /api/reply` 返回回答和有效期 15 分钟的 `speechTicket`。打开朗读的网页将回答全文发给本站后端 `POST /api/speech?ticket=…`，之后可以直接重播浏览器已收到的录音。问答和合成各自返回结果，语音服务中断时仍显示原回答。
