# 看山伴老公网服务

GitHub Pages 的问答和查资料调用 Cloudflare Worker `kanshan-replies`。生产地址由 `docs/index.html` 的 `data-service` 指定。D1 只记录北京时间每日用量，共用 `reply_quota` 表，公开问答每天两次，资料查询每天三十次，额度各自计算。

在 Cloudflare Worker 的 **Settings → Variables and Secrets** 填写以下配置并部署。添加密钥前，现有知乎直答继续接收问答。

| 变量 | 类型 | 填写内容 |
| --- | --- | --- |
| `GLM_BASE_URL` | Text | OpenAI 兼容接口的 HTTPS 地址。可填 API 基础地址或完整的 `/chat/completions` 地址，默认为 `https://open.bigmodel.cn/api/paas/v4`。 |
| `GLM_API_KEY` | Secret | API 服务商提供的密钥。 |
| `GLM_MODEL` | Text | 服务商提供的模型名称，默认为 `glm-4.7-flash`。 |

搜索需要 `ZHIHU_ACCESS_SECRET`，由后端调用同一开放平台的知乎站内搜索和全网搜索。两个服务凭据都存放在 Worker，浏览器只发送用户当次的内容。

部署时，以 `worker/index.mjs` 更新生产 Wrangler 配置的入口，保留 `fetch_redirect_error` 和现有 D1 绑定。新环境可用 `drizzle/0000_reply_quota.sql` 初始化数据库。部署后用 `/health` 确认 `replyProvider`、`searchReady` 与 `teamSpeech`。

## 团队语音服务

在生产 Worker 设置 `COSYVOICE_URL` 为团队模型网关的 HTTPS 合成地址。网关接收 `POST {"text":"回答原文"}` 并返回 WAV；需要鉴权时，在生产 Secret 中设置 `COSYVOICE_TOKEN`。模型、参考录音和转写留在运行 CosyVoice 的机器上。将模型绑定在回环地址，通过网关提供 HTTPS 访问。

配置团队网关后，在线回答会附带有效期 15 分钟的 `speechTicket`。网页将回答发给 `/api/speech?ticket=…`。`SPEECH_TICKET_SECRET` 可用于独立签名，默认复用服务端的知乎 Access Secret 或 GLM Key。团队网关待配置时，网页可使用公开 CosyVoice 合成。访客也可直接选择系统声音朗读。
