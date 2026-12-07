import assert from 'node:assert/strict'
import {test} from 'node:test'
import relay from '../pages-relay/public/_worker.js'
import worker from './index.mjs'

for (const reviewer of [false, true]) test((reviewer ? 'Review' : 'Public') + ' replies use configured VoxCPM2', async () => {
  const origin = 'https://kanshanforold.ccwu.cc'
  const voiceUrl = 'https://voice.example.test/synthesize'
  const answer = '您好，想听哪首歌？我给您找找。'
  const fixtureWav = Buffer.from('RIFF\x00\x00\x00\x00WAVE', 'latin1')
  const localModel = process.env.KANSHAN_TEST_VOXCPM_URL
  if (localModel) assert.equal(new URL(localModel).hostname, '127.0.0.1')
  const upstreamFetch = globalThis.fetch
  const quota = []
  const env = {
    GLM_API_KEY: 'test-reply-key', GLM_BASE_URL: 'https://reply.example.test/v1',
    REVIEW_ACCESS_CODE: 'test-review-code', VOXCPM_URL: voiceUrl,
    VOXCPM_TOKEN: 'test-voxcpm-token', COSYVOICE_URL: 'https://old.example.test/synthesize',
    DB: {prepare: () => ({bind(key, limit) {
      quota.push({key, limit})
      return {first: async () => ({used: 1})}
    }})},
  }
  let synthesisCalls = 0
  globalThis.fetch = async (url, options) => {
    if (String(url) === 'https://reply.example.test/v1/chat/completions') {
      return Response.json({choices: [{message: {content: answer}}]})
    }
    assert.equal(String(url), voiceUrl)
    assert.equal(options.headers.Authorization, `Bearer ${env.VOXCPM_TOKEN}`)
    assert.deepEqual(JSON.parse(options.body), {text: answer})
    synthesisCalls++
    if (localModel) return upstreamFetch(localModel, options)
    return new Response(fixtureWav, {headers: {'Content-Type': 'audio/wav'}})
  }
  const request = (path, body) => relay.fetch(new Request(`https://api.example.test${path}`, body ? {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'},
    body: JSON.stringify({...body, ...(reviewer && {reviewCode: env.REVIEW_ACCESS_CODE})}),
  } : {headers: {Origin: origin}}), {REPLIES: {fetch: message => worker.fetch(message, env)}})

  try {
    const health = await (await request('/health')).json()
    assert.equal(health.speechProvider, 'voxcpm2')
    assert.equal(health.teamSpeech, true)
    const reply = await request('/api/reply', {question: '我想听歌'})
    assert.equal(reply.status, 200)
    const {speechTicket} = await reply.json()
    assert.ok(speechTicket)
    const speechPath = `/api/speech?ticket=${encodeURIComponent(speechTicket)}`
    const tampered = await request(speechPath, {text: answer + '改写'})
    assert.equal(tampered.status, 403)
    assert.equal(synthesisCalls, 0)
    const started = performance.now()
    const speech = await request(speechPath, {text: answer})
    assert.equal(speech.status, 200)
    assert.equal(speech.headers.get('Content-Type'), 'audio/wav')
    assert.equal(speech.headers.get('Access-Control-Allow-Origin'), origin)
    const wav = Buffer.from(await speech.arrayBuffer())
    if (localModel) {
      assert.ok(wav.length > 44)
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
      assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
      console.log(`Public relay returned ${wav.length} WAV bytes in ${((performance.now() - started) / 1000).toFixed(2)}s`)
    } else {
      assert.deepEqual(wav, fixtureWav)
    }
    assert.equal(synthesisCalls, 1)
    assert.ok(quota.some(({key}) => reviewer ? key.endsWith(':review-reply') : !key.includes(':')))
    const speechQuota = quota.find(({key}) => key.endsWith(reviewer ? ':review-speech' : ':speech'))
    assert.equal(speechQuota?.limit, reviewer ? 20 : 100)
    env.VOXCPM_TOKEN = ''
    assert.equal((await (await request('/health')).json()).speechProvider, 'team')
  } finally {
    globalThis.fetch = upstreamFetch
  }
})

for (const reviewer of [false, true]) test((reviewer ? 'Review' : 'Public') + ' replies use Volcengine Doubao TTS', async () => {
  const origin = 'https://kanshanforold.ccwu.cc'
  const answer = '王奶奶，您好！'
  const fixtureWav = Buffer.from('524946462600000057415645666d74201000000001000100c05d000080bb00000200100064617461020000000100', 'hex')
  const upstreamFetch = globalThis.fetch
  const quota = []
  const env = {
    GLM_API_KEY: 'test-reply-key', GLM_BASE_URL: 'https://reply.example.test/v1',
    REVIEW_ACCESS_CODE: 'test-review-code', VOLC_TTS_API_KEY: 'test-volc-key',
    VOXCPM_URL: 'https://old-vox.example.test/synthesize', VOXCPM_TOKEN: 'test-old-vox-token',
    COSYVOICE_URL: 'https://old-cosy.example.test/synthesize',
    DB: {prepare: () => ({bind(key, limit) {
      quota.push({key, limit})
      return {first: async () => ({used: 1})}
    }})},
  }
  let synthesisCalls = 0
  let fail = false
  globalThis.fetch = async (url, options) => {
    if (String(url) === 'https://reply.example.test/v1/chat/completions') {
      return Response.json({choices: [{message: {content: answer}}]})
    }
    assert.equal(String(url), 'https://openspeech.bytedance.com/api/v3/tts/unidirectional')
    assert.equal(options.headers['X-Api-Key'], 'test-volc-key')
    assert.equal(options.headers['X-Api-Resource-Id'], 'seed-tts-2.0')
    assert.match(options.headers['X-Api-Request-Id'], /^[a-f0-9-]{36}$/)
    assert.deepEqual(JSON.parse(options.body).req_params, {
      text: answer, speaker: 'zh_female_tuanzi_uranus_bigtts', audio_params: {format: 'wav', sample_rate: 24000},
    })
    synthesisCalls++
    if (fail) return new Response(JSON.stringify({code: 123456, message: 'provider fixture error'}))
    return new Response([
      {code: 0, data: fixtureWav.subarray(0, 18).toString('base64')},
      {code: 0, data: fixtureWav.subarray(18).toString('base64')},
      {code: 20000000, message: 'OK'},
    ].map(frame => JSON.stringify(frame)).join('\r\n') + '\r\n')
  }
  const request = (path, body) => relay.fetch(new Request(`https://api.example.test${path}`, body ? {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'},
    body: JSON.stringify({...body, ...(reviewer && {reviewCode: env.REVIEW_ACCESS_CODE})}),
  } : {headers: {Origin: origin}}), {REPLIES: {fetch: message => worker.fetch(message, env)}})

  try {
    assert.equal((await (await request('/health')).json()).speechProvider, 'volcano')
    const reply = await request('/api/reply', {question: '打个招呼'})
    assert.equal(reply.status, 200)
    const {speechTicket} = await reply.json()
    assert.ok(speechTicket)
    const speechPath = `/api/speech?ticket=${encodeURIComponent(speechTicket)}`
    assert.equal((await request(speechPath, {text: answer + '改写'})).status, 403)
    assert.equal(synthesisCalls, 0)
    const speech = await request(speechPath, {text: answer})
    assert.equal(speech.status, 200)
    assert.equal(speech.headers.get('Content-Type'), 'audio/wav')
    assert.equal(speech.headers.get('Access-Control-Allow-Origin'), origin)
    assert.deepEqual(Buffer.from(await speech.arrayBuffer()), fixtureWav)
    assert.equal(synthesisCalls, 1)
    assert.equal(quota.find(({key}) => key.endsWith(reviewer ? ':review-speech' : ':speech'))?.limit, reviewer ? 20 : 100)
    fail = true
    assert.equal((await request(speechPath, {text: answer})).status, 502)
  } finally {
    globalThis.fetch = upstreamFetch
  }
})
