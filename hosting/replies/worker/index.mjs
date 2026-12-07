const siteOrigin = 'https://kanshanforold.ccwu.cc'
const allowedOrigins = new Set([siteOrigin, 'http://kanshanforold.ccwu.cc'])
const replyDailyLimit = 100
const searchDailyLimit = 30
const dashscopeSpeechDailyLimit = 6
const publicTranscriptionDailyLimit = 60
const reviewTranscriptionDailyLimit = 20
const wavHeaderBytes = 44
const wavBytesPerSecond = 32000
const maxRecordingBytes = wavHeaderBytes + 20 * wavBytesPerSecond
const searchSources = new Map([['zhihu', 'zhihu_search'], ['web', 'global_search']])
const shanghaiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

function quotaLimit(value, fallback) {
  const limit = Number(value)
  return Number.isInteger(limit) && limit > 0 && limit <= 10000 ? limit : fallback
}

async function reviewAccess(input, env) {
  if (!Object.hasOwn(input || {}, 'reviewCode')) return false
  const code = input.reviewCode
  const expected = env.REVIEW_ACCESS_CODE
  if (typeof code !== 'string' || code.length > 128 || !expected) return null
  const [given, valid] = await Promise.all([code, expected].map(value =>
    crypto.subtle.digest('SHA-256', encoder.encode(value))))
  let difference = 0
  const a = new Uint8Array(given), b = new Uint8Array(valid)
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i]
  return difference === 0 ? true : null
}

function json(body, status, origin) {
  const headers = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
  if (allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return Response.json(body, {status, headers})
}

async function readInput(request, maxBytes) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return ''
  const reader = request.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let length = 0
  let body = ''
  for (;;) {
    const {done, value} = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > maxBytes) {
      await reader.cancel()
      return ''
    }
    body += decoder.decode(value, {stream: true})
  }
  return JSON.parse(body + decoder.decode())
}

// The ticket ties synthesis on the public site to an answer that consumed a chat slot.
const speechTicketSeconds = 900
const maxReplyLength = 12000
const encoder = new TextEncoder()

function dashscopeEndpoint(env) {
  const workspace = env.DASHSCOPE_WORKSPACE_ID?.trim()
  if (!workspace || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(workspace)) return null
  return `https://${workspace}.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`
}

function speechProvider(env) {
  if (!speechSecret(env)) return null
  if (env.DB && env.VOLC_TTS_API_KEY?.trim()) return 'volcano'
  if (env.DB && env.VOXCPM_TOKEN?.trim() && voxEndpoint(env)) return 'voxcpm2'
  if (URL.canParse(env.COSYVOICE_URL) && new URL(env.COSYVOICE_URL).protocol === 'https:') return 'team'
  if (env.DB && env.DASHSCOPE_API_KEY?.trim() && dashscopeEndpoint(env)) return 'dashscope'
  return null
}

function voxEndpoint(env) {
  if (!URL.canParse(env.VOXCPM_URL)) return null
  const url = new URL(env.VOXCPM_URL)
  return url.protocol === 'https:' && !url.username && !url.password ? url : null
}

function speechSecret(env) {
  return env.SPEECH_TICKET_SECRET || env.ZHIHU_ACCESS_SECRET || env.GLM_API_KEY
}

async function ticketKey(env) {
  return crypto.subtle.importKey('raw', encoder.encode(speechSecret(env)),
    {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify'])
}

function ticketData(expiry, reply) {
  return encoder.encode(`kanshan-speech-v1\n${expiry}\n${reply}`)
}

async function issueTicket(env, reply) {
  const expiry = Math.floor(Date.now() / 1000) + speechTicketSeconds
  const bytes = await crypto.subtle.sign('HMAC', await ticketKey(env), ticketData(expiry, reply))
  const signature = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
  return expiry + '.' + signature
}

async function dashscopeSpeech(env, text) {
  const signal = AbortSignal.timeout(70000)
  const response = await fetch(dashscopeEndpoint(env), {
    method: 'POST', redirect: 'error', signal,
    headers: {Authorization: `Bearer ${env.DASHSCOPE_API_KEY.trim()}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      model: env.DASHSCOPE_COSYVOICE_MODEL?.trim() || 'cosyvoice-v3-flash',
      input: {text, voice: env.DASHSCOPE_COSYVOICE_VOICE?.trim() || 'longanyang', format: 'wav', sample_rate: 24000},
    }),
  })
  if (!response.ok) return response
  const result = await response.json()
  const url = new URL(result.output?.audio?.url)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid synthesis result URL')
  return fetch(url, {redirect: 'error', signal})
}

function teamSpeech(url, token, text) {
  const headers = {'Content-Type': 'application/json'}
  if (token) headers.Authorization = 'Bearer ' + token
  return fetch(url, {
    method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(90000), body: JSON.stringify({text}),
  })
}

async function volcanoSpeech(env, text) {
  const response = await fetch('https://openspeech.bytedance.com/api/v3/tts/unidirectional', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(70000),
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': env.VOLC_TTS_API_KEY.trim(),
      'X-Api-Resource-Id': env.VOLC_TTS_RESOURCE_ID?.trim() || 'seed-tts-2.0',
      'X-Api-Request-Id': crypto.randomUUID(),
    },
    body: JSON.stringify({
      user: {uid: 'kanshan-web'},
      req_params: {
        text,
        speaker: env.VOLC_TTS_SPEAKER?.trim() || 'zh_female_tuanzi_uranus_bigtts',
        audio_params: {format: 'wav', sample_rate: 24000},
      },
    }),
  })
  if (!response.ok) return response

  const chunks = []
  let totalBytes = 0
  for (const line of (await response.text()).split('\n')) {
    if (!line.trim()) continue
    const {code, data} = JSON.parse(line)
    if (code !== 0 && code !== 20000000) throw new Error('Volcengine synthesis did not complete')
    if (typeof data === 'string' && data) {
      const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0))
      chunks.push(bytes)
      totalBytes += bytes.length
    }
  }
  const wav = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    wav.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new Response(wav)
}

async function readSpeech(request, env, origin) {
  const provider = speechProvider(env)
  if (!provider) return json({error: '在线语音服务尚未配置。'}, 503, origin)
  const input = await readInput(request, 98304).catch(() => null)
  const {text} = input || {}
  const reviewer = await reviewAccess(input, env)
  if (reviewer === null) return json({error: '评审体验码无效。'}, 403, origin)
  if (typeof text !== 'string' || !text.trim() || text.length > maxReplyLength) {
    return json({error: '回答内容无效。'}, 400, origin)
  }
  const ticket = new URL(request.url).searchParams.get('ticket') || ''
  const match = /^(\d{10})\.([a-f0-9]{64})$/.exec(ticket)
  const now = Math.floor(Date.now() / 1000)
  if (!match || Number(match[1]) < now || Number(match[1]) > now + speechTicketSeconds) {
    return json({error: '朗读凭据无效或已过期。'}, 403, origin)
  }
  const signature = Uint8Array.from(match[2].match(/../g), pair => parseInt(pair, 16))
  if (!await crypto.subtle.verify('HMAC', await ticketKey(env), signature, ticketData(match[1], text))) {
    return json({error: '朗读凭据与回答不符。'}, 403, origin)
  }
  try {
    const publicLimit = provider === 'voxcpm2' || provider === 'volcano'
      ? quotaLimit(env.PUBLIC_REPLY_LIMIT, replyDailyLimit) : dashscopeSpeechDailyLimit
    if (env.DB && !await reserveSlot(env.DB, reviewer ? quotaLimit(env.REVIEW_SPEECH_LIMIT, 20)
      : quotaLimit(env.PUBLIC_SPEECH_LIMIT, publicLimit), reviewer ? 'review-speech' : 'speech')) {
      return json({error: reviewer ? '今天的评审语音次数已用完。' : '今天的公开语音次数已用完，请明天再试。'}, 429, origin)
    }
    let upstream
    if (provider === 'dashscope') upstream = await dashscopeSpeech(env, text)
    else if (provider === 'volcano') upstream = await volcanoSpeech(env, text)
    else if (provider === 'voxcpm2') upstream = await teamSpeech(voxEndpoint(env), env.VOXCPM_TOKEN.trim(), text)
    else upstream = await teamSpeech(env.COSYVOICE_URL, env.COSYVOICE_TOKEN, text)
    if (upstream.status === 429) return json({error: '在线语音服务达到调用限制，请稍后再试。'}, 429, origin)
    if (!upstream.ok) throw new Error('Upstream HTTP error')
    const audio = await upstream.arrayBuffer()
    const header = new TextDecoder('latin1').decode(audio.slice(0, 12))
    if (!header.startsWith('RIFF') || header.slice(8) !== 'WAVE') throw new Error('Invalid WAV')
    return new Response(audio, {headers: {
      'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'Vary': 'Origin',
      'Access-Control-Allow-Origin': origin, 'X-Content-Type-Options': 'nosniff',
    }})
  } catch {
    return json({error: '在线语音服务暂不可用，文字回答仍可阅读。'}, 502, origin)
  }
}

function replyProvider(env) {
  if (!env.DB) return null
  if (env.REPLY_PROVIDER === 'zhihu') return env.ZHIHU_ACCESS_SECRET ? 'zhihu' : null
  if (env.GLM_API_KEY?.trim()) return 'glm'
  return env.ZHIHU_ACCESS_SECRET ? 'zhihu' : null
}

function glmEndpoint(env) {
  try {
    const url = new URL(env.GLM_BASE_URL?.trim() || 'https://open.bigmodel.cn/api/paas/v4')
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null
    const path = url.pathname.replace(/\/+$/, '')
    url.pathname = path.endsWith('/chat/completions') ? path : `${path}/chat/completions`
    return url
  } catch {
    return null
  }
}

function reserveSlot(db, limit, category = '') {
  const day = shanghaiDate.format(new Date())
  return db.prepare(`
    INSERT INTO reply_quota(day, used) VALUES (?1, 1)
    ON CONFLICT(day) DO UPDATE SET used = used + 1 WHERE used < ?2
    RETURNING used
  `).bind(category ? `${day}:${category}` : day, limit).first()
}

function transcriptionReady(env) {
  return Boolean(env.AI && env.DB)
}

function validRecording(wav) {
  if (wav.byteLength < wavHeaderBytes + wavBytesPerSecond / 4) return false
  const header = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  const samplesLength = wav.byteLength - wavHeaderBytes
  // This endpoint accepts the canonical PCM WAV produced by the recorder.
  return header.getUint32(0) === 0x52494646 // RIFF
    && header.getUint32(4, true) === wav.byteLength - 8
    && header.getUint32(8) === 0x57415645 // WAVE
    && header.getUint32(12) === 0x666d7420 // fmt
    && header.getUint32(16, true) === 16
    && header.getUint16(20, true) === 1 // PCM
    && header.getUint16(22, true) === 1 // mono
    && header.getUint32(24, true) === 16000
    && header.getUint32(28, true) === wavBytesPerSecond
    && header.getUint16(32, true) === 2 // block alignment
    && header.getUint16(34, true) === 16
    && header.getUint32(36) === 0x64617461 // data
    && header.getUint32(40, true) === samplesLength
    && samplesLength % 2 === 0
}

async function readRecording(request) {
  if (Number(request.headers.get('Content-Length')) > maxRecordingBytes) return null
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const buffer = new Uint8Array(maxRecordingBytes)
  let size = 0
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) return buffer.subarray(0, size)
      if (size + value.byteLength > buffer.byteLength) {
        void reader.cancel().catch(() => {})
        return null
      }
      buffer.set(value, size)
      size += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }
}

function base64Recording(wav) {
  let binary = ''
  for (let offset = 0; offset < wav.length; offset += 8192) {
    binary += String.fromCharCode(...wav.subarray(offset, offset + 8192))
  }
  return btoa(binary)
}

async function transcribeRecording(request, env, origin) {
  if (!transcriptionReady(env)) return json({error: '在线听写尚未配置，可以先打字。'}, 503, origin)
  const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'audio/wav') return json({error: '录音格式不受支持，请重新录音。'}, 415, origin)
  const code = request.headers.get('X-Review-Code')
  const reviewer = await reviewAccess(code === null ? null : {reviewCode: code}, env)
  if (reviewer === null) return json({error: '评审体验码无效。'}, 403, origin)

  let wav
  try {
    wav = await readRecording(request)
  } catch {
    return json({error: '录音没有上传完整，请重试。'}, 400, origin)
  }
  if (!wav) return json({error: '录音最长 20 秒，请分段说。'}, 413, origin)
  if (!validRecording(wav)) return json({error: '没有收到有效的录音，请再说一次。'}, 400, origin)

  try {
    const limit = reviewer ? quotaLimit(env.REVIEW_TRANSCRIPTION_LIMIT, reviewTranscriptionDailyLimit)
      : quotaLimit(env.PUBLIC_TRANSCRIPTION_LIMIT, publicTranscriptionDailyLimit)
    if (!await reserveSlot(env.DB, limit, reviewer ? 'review-transcription' : 'transcription')) {
      const quota = reviewer ? '评审' : '公开'
      return json({error: `今天的${quota}听写次数已用完，可以先打字。`}, 429, origin)
    }
  } catch {
    return json({error: '听写服务暂不可用，可以先打字。'}, 503, origin)
  }

  try {
    const result = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
      audio: base64Recording(wav), task: 'transcribe', language: 'zh', vad_filter: true,
    })
    if (typeof result?.text !== 'string') throw new Error('Invalid transcription')
    const text = result.text.replace(/[\u0000-\u001f\u007f\s]+/gu, ' ').trim().slice(0, 200)
      .replace(/[\uD800-\uDBFF]$/u, '')
    if (!text) return json({error: '没有听清，请再说一次。'}, 422, origin)
    return json({text}, 200, origin)
  } catch {
    return json({error: '在线听写暂不可用，请重试或先打字。'}, 502, origin)
  }
}

async function getReply(env, question, origin, reviewer, previous) {
  const provider = replyProvider(env)
  if (!provider) return json({error: '问答服务还在准备中。'}, 503, origin)
  const useGLM = provider === 'glm'
  const url = useGLM ? glmEndpoint(env) : 'https://developer.zhihu.com/v1/chat/completions'
  if (!url) return json({error: '模型地址格式有误，请配置有效的 HTTPS 地址。'}, 503, origin)

  try {
    const slot = await reserveSlot(env.DB, reviewer ? quotaLimit(env.REVIEW_REPLY_LIMIT, 20)
      : quotaLimit(env.PUBLIC_REPLY_LIMIT, replyDailyLimit), reviewer ? 'review-reply' : '')
    if (!slot) return json({error: reviewer ? '今天的评审问答次数已用完。' : '今天的公开试用次数已用完，请明天再试。'}, 429, origin)
  } catch {
    return json({error: '问答服务暂时不可用，请稍后再试。'}, 503, origin)
  }

  const providerName = useGLM ? '智谱 GLM' : '知乎直答'
  const headers = {
    Authorization: `Bearer ${useGLM ? env.GLM_API_KEY.trim() : env.ZHIHU_ACCESS_SECRET}`,
    'Content-Type': 'application/json',
  }
  if (!useGLM) headers['X-Request-Timestamp'] = String(Math.floor(Date.now() / 1000))
  const model = useGLM ? env.GLM_MODEL?.trim() || 'glm-4.7-flash' : 'zhida-fast-1p5'
  const request = {model, stream: false, messages: [
    {role: 'system', content: '你是陪伴助手看山。请用朴实中文和长辈交流，直接回答问题，通常用两到四句话。不确定就说明。对健康或求助问题，不诊断、不建议调整药物、不声称已联系家人或急救。'},
    ...(typeof previous?.question === 'string' && typeof previous?.reply === 'string' ? [
      {role: 'user', content: previous.question.slice(0, 200)},
      {role: 'assistant', content: previous.reply.slice(0, 600)},
    ] : []),
    {role: 'user', content: question},
  ]}
  if (useGLM && url.origin === 'https://open.bigmodel.cn') {
    request.max_tokens = 1024
    if (/^glm-(?:4\.[5-9]|[5-9])/.test(model)) request.thinking = {type: 'disabled'}
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers,
      body: JSON.stringify(request),
    })
    if (response.status === 401 || response.status === 403) {
      return json({error: `${providerName}的凭据或模型权限有问题，请联系站点维护者。`}, 502, origin)
    }
    if (response.status === 429) return json({error: `${providerName}暂时达到调用限制，请稍后再试。`}, 429, origin)
    if (!response.ok) return json({error: `暂时无法使用${providerName}，请稍后再试。`}, 502, origin)
    const result = await response.json()
    const reply = result.choices?.[0]?.message?.content
    if (typeof reply === 'string' && reply.trim()) {
      const result = {reply: reply.trim(), provider}
      if (speechProvider(env) && result.reply.length <= maxReplyLength) {
        result.speechTicket = await issueTicket(env, result.reply)
      }
      return json(result, 200, origin)
    }
  } catch {
    return json({error: `暂时没有收到${providerName}的回答，请稍后再试。`}, 502, origin)
  }
  return json({error: `${providerName}暂未返回内容，请换个问法再试。`}, 502, origin)
}

function searchResult(item) {
  if (typeof item?.Title !== 'string' || !item.Title.trim() || typeof item.Url !== 'string') return null
  let url
  try { url = new URL(item.Url) } catch { return null }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
  return {
    url: url.href,
    title: item.Title.replace(/<\/?em>/gi, '').trim().slice(0, 180),
    author: typeof item.AuthorName === 'string' ? item.AuthorName.trim().slice(0, 120) : '',
    summary: typeof item.ContentText === 'string' ? item.ContentText.replace(/<\/?em>/gi, '').trim().slice(0, 500) : '',
    domain: url.hostname,
  }
}

async function searchKnowledge(env, query, scope, origin, reviewer) {
  if (!env.ZHIHU_ACCESS_SECRET || !env.DB) return json({error: '知乎搜索尚未配置，请联系站点维护者。'}, 503, origin)
  try {
    if (!await reserveSlot(env.DB, reviewer ? quotaLimit(env.REVIEW_SEARCH_LIMIT, 20)
      : quotaLimit(env.PUBLIC_SEARCH_LIMIT, searchDailyLimit), reviewer ? 'review-search' : 'search')) {
      return json({error: reviewer ? '今天的评审资料查询次数已用完。' : '今天的公开资料查询次数已用完，请明天再试。'}, 429, origin)
    }
  } catch {
    return json({error: '资料查询暂时不可用，请稍后再试。'}, 503, origin)
  }

  const url = new URL(`https://developer.zhihu.com/api/v1/content/${searchSources.get(scope)}`)
  url.searchParams.set('Query', query)
  url.searchParams.set('Count', '6')
  try {
    const response = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(10000), headers: {
        Authorization: `Bearer ${env.ZHIHU_ACCESS_SECRET}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
    })
    const payload = await response.json().catch(() => ({}))
    const code = Number(payload?.Code)
    if ([401, 403].includes(response.status) || code === 20001) {
      return json({error: '知乎搜索鉴权失败或当前凭据缺少搜索权限，请联系站点维护者。'}, 502, origin)
    }
    if (response.status === 429 || code === 30001) {
      return json({error: '知乎搜索暂时达到调用限制，请稍后再试。'}, 429, origin)
    }
    if (response.ok && code === 0 && Array.isArray(payload?.Data?.Items)) {
      return json({items: payload.Data.Items.slice(0, 6).map(searchResult).filter(Boolean)}, 200, origin)
    }
  } catch {
    // Return a stable browser message when the upstream network or response fails.
  }
  return json({error: '暂时无法查询知乎资料，请稍后再试。'}, 502, origin)
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (pathname === '/health' && request.method === 'GET') {
      const provider = replyProvider(env)
      const ready = Boolean(provider && (provider !== 'glm' || glmEndpoint(env)))
      const speech = speechProvider(env)
      return json({ready, replyProvider: provider, searchReady: Boolean(env.ZHIHU_ACCESS_SECRET && env.DB),
        teamSpeech: speech === 'team' || speech === 'voxcpm2', speechProvider: speech, reviewReady: Boolean(env.REVIEW_ACCESS_CODE && env.DB),
        transcriptionReady: transcriptionReady(env)}, 200, origin)
    }
    if (pathname === '/' && request.method === 'GET') {
      return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>看山伴老在线问答</title><main><h1>看山伴老在线问答</h1><p><a href="${siteOrigin}/#try-chat">打开看山伴老的问答页面</a></p></main></html>`, {
        headers: {'Content-Type': 'text/html; charset=utf-8'},
      })
    }
    if (!['/api/reply', '/api/speech', '/api/knowledge/search', '/api/transcribe'].includes(pathname)) return json({error: '这个网址不存在。'}, 404, origin)
    if (!allowedOrigins.has(origin)) return json({error: '请从看山伴老网站打开此服务。'}, 403, origin)
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': pathname === '/api/transcribe' ? 'Content-Type, X-Review-Code' : 'Content-Type',
        'Access-Control-Max-Age': '300',
        Vary: 'Origin',
      }})
    }
    if (request.method !== 'POST') return json({error: '请使用网站上的发送按钮。'}, 405, origin)

    if (pathname === '/api/speech') return readSpeech(request, env, origin)
    if (pathname === '/api/transcribe') return transcribeRecording(request, env, origin)
    const input = await readInput(request, 4096).catch(() => null)
    const reviewer = await reviewAccess(input, env)
    if (reviewer === null) return json({error: '评审体验码无效。'}, 403, origin)
    if (pathname === '/api/knowledge/search') {
      const query = typeof input?.query === 'string' ? input.query.trim() : ''
      if (!query || query.length > 100) return json({error: '请输入 100 字以内的关键词。'}, 400, origin)
      if (!searchSources.has(input.scope)) return json({error: '请选择知乎站内或全网。'}, 400, origin)
      return searchKnowledge(env, query, input.scope, origin, reviewer)
    }
    const question = typeof input?.question === 'string' ? input.question.trim() : ''
    if (!question || question.length > 200) return json({error: '请输入 200 字以内的问题。'}, 400, origin)
    return getReply(env, question, origin, reviewer, input.previous)
  },
}
