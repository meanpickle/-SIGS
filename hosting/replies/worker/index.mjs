const siteOrigin = 'https://kanshanforold.ccwu.cc'
const allowedOrigins = new Set([siteOrigin, 'http://kanshanforold.ccwu.cc'])
const dailyLimit = 2
const shanghaiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

function json(body, status, origin) {
  const headers = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
  if (allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return Response.json(body, {status, headers})
}

async function readQuestion(request) {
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
    if (length > 4096) {
      await reader.cancel()
      return ''
    }
    body += decoder.decode(value, {stream: true})
  }
  const input = JSON.parse(body + decoder.decode())
  const question = typeof input?.question === 'string' ? input.question.trim() : ''
  return question.length <= 200 ? question : ''
}

async function getReply(env, question, origin) {
  if (!env.ZHIHU_ACCESS_SECRET || !env.DB) return json({error: '问答服务还在准备中。'}, 503, origin)

  try {
    const slot = await env.DB.prepare(`
      INSERT INTO reply_quota(day, used) VALUES (?1, 1)
      ON CONFLICT(day) DO UPDATE SET used = used + 1 WHERE used < ?2
      RETURNING used
    `).bind(shanghaiDate.format(new Date()), dailyLimit).first()
    if (!slot) return json({error: '今天的公开试用次数已用完，请明天再试。'}, 429, origin)
  } catch {
    return json({error: '问答服务暂时不可用，请稍后再试。'}, 503, origin)
  }

  try {
    const response = await fetch('https://developer.zhihu.com/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${env.ZHIHU_ACCESS_SECRET}`,
        'Content-Type': 'application/json',
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
      },
      body: JSON.stringify({model: 'zhida-fast-1p5', stream: false, messages: [
        {role: 'system', content: '你是陪伴助手看山。请用朴实中文和长辈交流，直接回答问题，通常用两到四句话。不确定就说明。对健康或求助问题，不诊断、不建议调整药物、不声称已联系家人或急救。'},
        {role: 'user', content: question},
      ]}),
    })
    if (response.status === 429) return json({error: '知乎直答暂时达到调用限制，请稍后再试。'}, 429, origin)
    if (!response.ok) return json({error: '暂时无法连接知乎直答，请稍后再试。'}, 502, origin)
    const result = await response.json()
    const reply = result.choices?.[0]?.message?.content
    if (typeof reply === 'string' && reply.trim()) return json({reply: reply.trim()}, 200, origin)
  } catch {
    return json({error: '暂时没有收到知乎直答，请稍后再试。'}, 502, origin)
  }
  return json({error: '知乎直答暂未返回内容，请换个问法再试。'}, 502, origin)
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (pathname === '/health' && request.method === 'GET') {
      return json({ready: Boolean(env.ZHIHU_ACCESS_SECRET && env.DB)}, 200, origin)
    }
    if (pathname === '/' && request.method === 'GET') {
      return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>看山伴老在线问答</title><main><h1>看山伴老在线问答</h1><p><a href="${siteOrigin}/#try-chat">打开看山伴老的问答页面</a></p></main></html>`, {
        headers: {'Content-Type': 'text/html; charset=utf-8'},
      })
    }
    if (pathname !== '/api/reply') return json({error: '这个网址不存在。'}, 404, origin)
    if (!allowedOrigins.has(origin)) return json({error: '请从看山伴老网站打开问答。'}, 403, origin)
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '300',
        Vary: 'Origin',
      }})
    }
    if (request.method !== 'POST') return json({error: '请使用网站上的发送按钮。'}, 405, origin)

    const question = await readQuestion(request).catch(() => '')
    if (!question) return json({error: '请输入 200 字以内的问题。'}, 400, origin)
    return getReply(env, question, origin)
  },
}
