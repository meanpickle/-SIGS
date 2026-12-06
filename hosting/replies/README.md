# 看山伴老公网服务

GitHub Pages 的问答和查资料通过 Cloudflare Pages 入口 `https://kanshan-companion-api.pages.dev` 调用 Worker `kanshan-replies`。生产地址在 `frontend/src/publicDemo.js` 中设置，可通过构建变量 `VITE_DEMO_API` 覆盖。D1 只记录北京时间每日用量，共用 `reply_quota` 表，公开问答每天一百次，资料查询每天三十次，额度各自计算。

在 Cloudflare Worker 的 **Settings → Variables and Secrets** 填写以下配置并部署。添加密钥前，现有知乎直答继续接收问答。

| 变量 | 类型 | 填写内容 |
| --- | --- | --- |
| `GLM_BASE_URL` | Text | OpenAI 兼容接口的 HTTPS 地址。可填 API 基础地址或完整的 `/chat/completions` 地址，默认为 `https://open.bigmodel.cn/api/paas/v4`。 |
| `GLM_API_KEY` | Secret | API 服务商提供的密钥。 |
| `GLM_MODEL` | Text | 服务商提供的模型名称，默认为 `glm-4.7-flash`。 |

搜索需要 `ZHIHU_ACCESS_SECRET`，由后端调用同一开放平台的知乎站内搜索和全网搜索。两个服务凭据都存放在 Worker，浏览器只发送用户当次的内容。

部署时，以 `worker/index.mjs` 更新生产 Wrangler 配置的入口，保留 `fetch_redirect_error` 和现有 D1 绑定。新环境可用 `drizzle/0000_reply_quota.sql` 初始化数据库。部署后用 `/health` 确认 `replyProvider`、`searchReady` 与 `teamSpeech`。

Pages 入口的配置在 `pages-relay/`，通过 `REPLIES` 服务绑定调用现有 Worker，密钥统一配置在 `kanshan-replies`。更新入口时，在该目录运行 `wrangler pages deploy ./public --project-name kanshan-companion-api --branch main`。

## 在线听写

在现有 `kanshan-replies` Worker 的 Wrangler 配置里增加 Workers AI 绑定，保留现有 D1 绑定和 Secrets。

```toml
[ai]
binding = "AI"
```

部署后确认 Pages API 的 `/health` 返回 `transcriptionReady: true`。浏览器向 `POST /api/transcribe` 发送 0.25–20 秒的单声道 16 kHz PCM WAV。Worker 调用 Workers AI 转写，并用 D1 统计调用次数。公开和评审分别默认每天 60 次和 20 次，可用 `PUBLIC_TRANSCRIPTION_LIMIT` 和 `REVIEW_TRANSCRIPTION_LIMIT` 调整。评审请求的 `X-Review-Code` 使用现有评审码。应用不会保存录音或转写结果。

## 在线语音

团队可以使用 `cosyvoice_server.py` 在 CosyVoice 推理环境中提供合成服务。自托管时，将 `COSYVOICE_URL` 设为团队网关的 HTTPS 合成地址。网关接收 `POST {"text":"回答原文"}` 并返回 WAV。需要鉴权时，设置 Secret `COSYVOICE_TOKEN`。

也可接入阿里云百炼华北 2（北京）工作空间的 CosyVoice。在 Worker 的 **Variables and Secrets** 添加 `DASHSCOPE_WORKSPACE_ID`（Text）和 `DASHSCOPE_API_KEY`（Secret）。默认用 `cosyvoice-v3-flash` 和云端预置音色 `longanyang`。可通过 `DASHSCOPE_COSYVOICE_MODEL` 和 `DASHSCOPE_COSYVOICE_VOICE` 指定其他兼容模型和音色。使用复刻音色时，填写百炼返回的音色 ID 和它对应的模型。团队网关优先于百炼。百炼按合成文本计费，公开站点每天最多发出六次百炼合成请求。[百炼 CosyVoice HTTP 接口](https://help.aliyun.com/zh/model-studio/cosyvoice-tts-http-api)

配置后 `/health` 的 `speechProvider` 显示 `team` 或 `dashscope`。在线回答会附带有效期 15 分钟的 `speechTicket`。网页将回答发给 `/api/speech?ticket=…` 并播放返回的 WAV。`SPEECH_TICKET_SECRET` 可用于独立签名，默认复用服务端的知乎 Access Secret 或 GLM Key。语音服务待配置时，双屏页仍显示文字回答。合成失败时页面显示文字回答。
