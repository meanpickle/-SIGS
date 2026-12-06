# 看山伴老公网服务

GitHub Pages 的问答和查资料调用 Cloudflare Worker `kanshan-replies`。生产地址由 `docs/index.html` 的 `data-service` 指定。D1 只记录北京时间每日用量，共用 `reply_quota` 表，公开问答每天两次，资料查询每天三十次，额度各自计算。

问答添加 Worker Secret `GLM_API_KEY` 即启用智谱 GLM。可用 `GLM_MODEL` 覆盖默认模型 `glm-4.7-flash`。添加密钥前，现有知乎直答继续接收问答。搜索需要 `ZHIHU_ACCESS_SECRET`，由后端调用同一开放平台的知乎站内搜索和全网搜索。两个服务凭据都存放在 Worker，浏览器只发送用户当次的内容。

部署时，以 `worker/index.mjs` 更新生产 Wrangler 配置的入口，保留 `fetch_redirect_error` 和现有 D1 绑定。新环境可用 `drizzle/0000_reply_quota.sql` 初始化数据库。部署后用 `/health` 确认 `replyProvider`、`searchReady` 与 `teamSpeech`。

## 团队语音服务

在生产 Worker 设置 `COSYVOICE_URL` 为团队模型网关的 HTTPS 合成地址。网关接收 `POST {"text":"回答原文"}` 并返回 WAV；需要鉴权时，在生产 Secret 中设置 `COSYVOICE_TOKEN`。模型、参考录音和转写留在运行 CosyVoice 的机器上。将模型绑定在回环地址，通过网关提供 HTTPS 访问。

配置团队网关后，在线回答会附带有效期 15 分钟的 `speechTicket`。网页将回答发给 `/api/speech?ticket=…`。`SPEECH_TICKET_SECRET` 可用于独立签名，默认复用服务端的知乎 Access Secret 或 GLM Key。团队网关待配置时，网页可使用公开 CosyVoice 合成。访客也可直接选择系统声音朗读。
