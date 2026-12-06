// The SIGS voice branch uses this public reference and transcript with CosyVoice 3.
const space = 'https://funaudiollm-fun-cosyvoice3-0-5b.hf.space'
const api = space + '/gradio_api'
const reference = 'https://huggingface.co/spaces/FunAudioLLM/Fun-CosyVoice3-0.5B/resolve/8f4b0bef877a96a87bd1e317d887825badfcf0d6/zero_shot_prompt.wav'
const transcript = '希望你以后能够做的比我还好呦。'
let referencePath = ''

async function fetchOK(url, options) {
  const response = await fetch(url, {...options, credentials: 'omit'})
  if (!response.ok) throw new Error('CosyVoice HTTP ' + response.status)
  return response
}

async function getReference(signal) {
  if (referencePath) return referencePath
  const audio = await (await fetchOK(reference, {signal})).blob()
  const form = new FormData()
  form.append('files', audio, 'zero_shot_prompt.wav')
  const uploaded = await (await fetchOK(api + '/upload', {method: 'POST', body: form, signal})).json()
  if (typeof uploaded[0] !== 'string') throw new Error('Missing reference')
  referencePath = uploaded[0]
  return referencePath
}

async function synthesize(text, signal) {
  const path = await getReference(signal)
  const file = {path, orig_name: 'zero_shot_prompt.wav', meta: {_type: 'gradio.FileData'}}
  // Gradio validates the instruction dropdown even in zero-shot mode, where it is ignored.
  const data = [text, 'zero_shot', transcript, file, null,
    'You are a helpful assistant. 请用广东话表达。<|endofprompt|>', 42, false, 'Zh']
  const call = api + '/call/generate_audio'
  const job = await (await fetchOK(call, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({data}), signal,
  })).json()
  if (!job.event_id) throw new Error('Missing speech job')
  const events = await (await fetchOK(call + '/' + encodeURIComponent(job.event_id), {signal})).text()
  for (const record of events.replace(/\r/g, '').split('\n\n')) {
    if (record.includes('event: error')) {
      referencePath = ''
      throw new Error('Voice service unavailable')
    }
    if (!record.includes('event: complete')) continue
    const line = record.split('\n').find(item => item.startsWith('data:'))
    const url = new URL(JSON.parse(line.slice(5))[0].url, space)
    if (url.origin !== space || !url.pathname.startsWith('/gradio_api/file=')) throw new Error('Invalid audio URL')
    return readWav(await fetchOK(url, {signal}))
  }
  throw new Error('Missing audio')
}

async function readWav(response) {
  const audio = await response.blob()
  const header = await audio.slice(0, 12).text()
  if (!header.startsWith('RIFF') || header.slice(8) !== 'WAVE') throw new Error('Expected WAV')
  return audio
}

function chunks(text) {
  // The public model accepts at most 200 Unicode characters per request.
  const parts = []
  let part = []
  let boundary = 0
  for (const character of text.trim()) {
    part.push(character)
    if (/[。！？；，、.!?;\n\s]/u.test(character)) boundary = part.length
    if (part.length === 180) {
      parts.push(part.splice(0, boundary || part.length).join('').trim())
      boundary = 0
    }
  }
  if (part.length) parts.push(part.join('').trim())
  return parts.filter(Boolean)
}

class KanshanReplyVoice extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return
    const root = this.attachShadow({mode: 'open'})
    root.innerHTML = `<style>
      :host{display:block;color:inherit;font:inherit}
      .controls{display:flex;align-items:center;gap:.65rem 1rem;flex-wrap:wrap}
      label{display:inline-flex;align-items:center;gap:.5rem;font-weight:650;cursor:pointer}
      input{width:1.15rem;height:1.15rem;accent-color:#234994}
      button{font:inherit;color:inherit;background:white;border:1px solid #8798a9;border-radius:.45rem;padding:.25rem .8rem;cursor:pointer}
      button:focus-visible,input:focus-visible{outline:3px solid #456aa1;outline-offset:3px}
      p{font-size:.88em;line-height:1.5;margin:.25rem 0;color:#456}
      [role=status]:empty{display:none}
    </style><div class="controls"><label><input type="checkbox">用看山的声音朗读回答</label><button type="button" hidden>朗读回答</button></div>
    <p>开启后，将回答文字发给 Hugging Face 上的 CosyVoice 合成语音。</p><p role="status"></p>`
    this.toggle = root.querySelector('input')
    this.toggle.checked = false
    // Set speech-endpoint to the team's public HTTPS /api/speech when deployed.
    this.endpoint = this.getAttribute('speech-endpoint')
    if (this.endpoint) {
      const url = new URL(this.endpoint, location.href)
      if (url.protocol !== 'https:') throw new Error('Speech endpoint must use HTTPS')
      this.endpoint = url.href
      root.querySelector('p').textContent = '开启后，将回答文字交给看山伴老的语音服务朗读。'
    }
    this.button = root.querySelector('button')
    this.status = root.querySelector('[role=status]')
    this.audio = new Audio()
    this.audio.addEventListener('ended', () => this.finishPart())
    this.audio.addEventListener('error', () => {
      if (this.audio.error && this.job) this.fail('音频播放失败，可以重新朗读。')
    })
    this.defaultEndpoint = this.endpoint
    this.clips = []
    this.parts = []
    this.sample = this.getAttribute('sample') || ''
    this.stop()
    this.toggle.onchange = () => {
      if (this.enabled && this.reply) this.play()
      else this.stop()
    }
    this.button.onclick = () => this.job ? this.stop() : this.play()
  }

  setTeamAvailable(available) {
    this.teamAvailable = available
    if (!this.defaultEndpoint) this.shadowRoot.querySelector('p').textContent = available
      ? '开启后，在线回答由团队的看山语音服务朗读。'
      : '开启后，将回答文字发给 Hugging Face 上的 CosyVoice 合成语音。'
  }

  get enabled() { return Boolean(this.toggle?.checked) }
  disconnectedCallback() { this.clear() }

  stop() {
    this.job?.abort()
    this.job = null
    if (!this.audio) return
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.status.textContent = ''
    this.button.hidden = this.reply ? !this.enabled : !this.sample
    this.button.textContent = this.reply ? '朗读回答' : '试听看山的声音'
  }

  clear() {
    this.reply = false
    this.endpoint = this.defaultEndpoint
    for (const url of this.clips || []) URL.revokeObjectURL(url)
    this.clips = []
    this.parts = []
    this.stop()
  }

  setReply(text, autoplay = true, endpoint) {
    this.clear()
    this.endpoint = endpoint || this.defaultEndpoint
    if (this.teamAvailable && !this.endpoint) {
      this.status.textContent = '这条回答暂时只有文字。'
      return
    }
    this.parts = this.endpoint ? [text] : chunks(text)
    this.reply = this.parts.length > 0
    this.button.hidden = !this.parts.length || !this.enabled
    if (!this.button.hidden && autoplay) this.play()
  }

  play() {
    this.stop()
    if (this.reply && !this.enabled) return
    if (!this.parts.length && this.sample) this.parts = chunks(this.sample)
    if (!this.parts.length) return
    this.job = new AbortController()
    this.index = 0
    this.button.textContent = '停止朗读'
    this.playPart(this.job)
  }

  fail(message) {
    this.stop()
    this.status.textContent = message
  }

  async playPart(job) {
    const index = this.index
    let timer
    try {
      // The greeting was generated with the branch's reference voice and ships with Pages.
      if (!this.reply && !this.endpoint) {
        this.audio.src = new URL('./kanshan-greeting.wav', import.meta.url).href
      } else {
        if (!this.clips[index]) {
          this.status.textContent = '看山正在准备语音…'
          timer = setTimeout(() => {
            if (this.job === job) this.fail('合成等待超时，可以点「朗读回答」重试。')
          }, 120000)
          const text = this.parts[index]
          const clip = this.endpoint
            ? await readWav(await fetchOK(this.endpoint, {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({text}), signal: job.signal,
              }))
            : await synthesize(text, job.signal)
          if (job.signal.aborted) return
          this.clips[index] = URL.createObjectURL(clip)
        }
        this.audio.src = this.clips[index]
      }
      this.audio.playbackRate = this.endpoint ? 1 : 0.85
      this.audio.preservesPitch = true
      await this.audio.play()
      if (!job.signal.aborted) this.status.textContent = '看山正在朗读…'
    } catch (error) {
      if (!job.signal.aborted) this.fail(error.name === 'NotAllowedError'
        ? '语音已准备好，点「朗读回答」即可播放。'
        : (this.endpoint ? '团队语音服务暂不可用，可以稍后重试。' : '在线语音暂不可用，公共服务有使用额度。您可以先阅读回答，稍后再试。'))
    } finally { clearTimeout(timer) }
  }

  finishPart() {
    if (!this.job) return
    this.index += 1
    if (this.index < this.parts.length) this.playPart(this.job)
    else {
      this.stop()
      this.button.textContent = this.reply ? '再听一次' : '试听看山的声音'
    }
  }
}

if (!customElements.get('kanshan-reply-voice')) customElements.define('kanshan-reply-voice', KanshanReplyVoice)
