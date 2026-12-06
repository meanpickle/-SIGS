// The SIGS voice branch uses this public reference and transcript with CosyVoice 3.
const space = 'https://funaudiollm-fun-cosyvoice3-0-5b.hf.space'
const api = space + '/gradio_api'
const reference = 'https://huggingface.co/spaces/FunAudioLLM/Fun-CosyVoice3-0.5B/resolve/8f4b0bef877a96a87bd1e317d887825badfcf0d6/zero_shot_prompt.wav'
const transcript = '希望你以后能够做的比我还好呦。'
let referencePath = ''

async function fetchOK(url, options) {
  const response = await fetch(url, {...options, credentials: 'omit'})
  if (!response.ok) throw Object.assign(new Error('CosyVoice HTTP ' + response.status), {status: response.status})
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
      button{font:inherit;color:inherit;background:white;border:1px solid #8798a9;border-radius:.45rem;padding:.25rem .8rem;min-height:48px;cursor:pointer}
      button:focus-visible,input:focus-visible{outline:3px solid #456aa1;outline-offset:3px}
      p{font-size:.88em;line-height:1.5;margin:.25rem 0;color:#456}
      [role=status]:empty{display:none}
    </style><div class="controls"><label><input type="checkbox">自动朗读回答</label><button type="button" data-sample>试听看山的声音</button><button type="button" data-reply hidden>用看山音色朗读</button><button type="button" data-browser hidden>用系统声音朗读</button></div>
    <p>看山音色由在线 CosyVoice 合成。也可选择浏览器提供的系统声音。</p><p role="status"></p>`
    this.toggle = root.querySelector('input')
    // Set speech-endpoint to the team's public HTTPS /api/speech when deployed.
    const configured = this.getAttribute('speech-endpoint')
    if (configured) {
      const url = new URL(configured, location.href)
      if (url.protocol === 'https:') this.defaultEndpoint = url.href
    }
    this.replyButton = root.querySelector('[data-reply]')
    this.browserButton = root.querySelector('[data-browser]')
    this.sampleButton = root.querySelector('[data-sample]')
    this.sampleButton.hidden = !this.hasAttribute('sample')
    this.status = root.querySelector('[role=status]')
    this.audio = new Audio()
    this.audio.addEventListener('ended', () => {
      if (this.audio.ended) this.finishPart()
    })
    this.clips = []
    this.parts = []
    this.stop()
    this.toggle.onchange = () => {
      if (this.toggle.checked && this.parts.length) this.play('reply')
      else if (this.kind === 'reply' || this.kind === 'browser') this.stop()
    }
    this.sampleButton.onclick = () => this.kind === 'sample' ? this.stop() : this.play('sample')
    this.replyButton.onclick = () => this.kind === 'reply' ? this.stop() : this.play('reply')
    this.browserButton.onclick = () => this.kind === 'browser' ? this.stop() : this.play('browser')
  }

  disconnectedCallback() { this.clear() }

  stop() {
    this.job?.abort()
    this.job = null
    this.kind = null
    if (this.utterance) {
      this.utterance = null
      window.speechSynthesis.cancel()
    }
    if (!this.audio) return
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.status.textContent = ''
    this.replyButton.textContent = '用看山音色朗读'
    this.browserButton.textContent = '用系统声音朗读'
    this.sampleButton.textContent = '试听看山的声音'
  }

  clear() {
    this.stop()
    for (const url of this.clips || []) URL.revokeObjectURL(url)
    this.clips = []
    this.parts = []
    this.replyText = ''
    this.resumeIndex = 0
    if (this.replyButton) this.replyButton.hidden = true
    if (this.browserButton) this.browserButton.hidden = true
  }

  setReply(text, autoplay = true, endpoint) {
    this.clear()
    this.endpoint = endpoint || this.defaultEndpoint
    this.parts = this.endpoint ? [text] : chunks(text)
    this.replyText = text
    this.replyButton.hidden = !this.parts.length
    this.browserButton.hidden = !this.parts.length || !window.speechSynthesis || !window.SpeechSynthesisUtterance
    if (this.parts.length && autoplay && this.toggle.checked) this.play('reply')
  }

  play(kind) {
    this.stop()
    this.dispatchEvent(new Event('voice-start'))
    this.kind = kind
    this.job = new AbortController()
    this.index = kind === 'reply' ? this.resumeIndex : 0
    if (kind === 'reply') this.resumeIndex = 0
    if (kind === 'sample') {
      const job = this.job
      this.sampleButton.textContent = '停止试听'
      this.audio.src = new URL('./kanshan-greeting.wav', import.meta.url).href
      this.audio.playbackRate = 0.85
      this.audio.play().catch(() => {
        if (this.job === job) this.fail('试听音频暂时无法播放。')
      })
    } else if (kind === 'browser') {
      this.readWithBrowser(this.job)
    } else {
      this.replyButton.textContent = '停止朗读'
      this.playPart(this.job)
    }
  }

  fail(message) {
    this.stop()
    this.status.textContent = message
  }

  async playPart(job) {
    const index = this.index
    try {
      if (!this.clips[index]) {
        this.status.textContent = '看山正在准备语音…'
        const request = new AbortController()
        const cancel = () => request.abort(job.signal.reason)
        const timer = setTimeout(() => request.abort(new DOMException('Speech synthesis timed out', 'TimeoutError')),
          this.endpoint ? 95000 : 45000)
        job.signal.addEventListener('abort', cancel, {once: true})
        try {
          const text = this.parts[index]
          const signal = request.signal
          const clip = this.endpoint
            ? await readWav(await fetchOK(this.endpoint, {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({text}), signal,
              }))
            : await synthesize(text, signal)
          if (job.signal.aborted) return
          this.clips[index] = URL.createObjectURL(clip)
        } finally {
          clearTimeout(timer)
          job.signal.removeEventListener('abort', cancel)
        }
      }
      this.audio.src = this.clips[index]
      this.audio.playbackRate = this.endpoint ? 1 : 0.85
      this.audio.preservesPitch = true
      await this.audio.play()
      if (!job.signal.aborted) this.status.textContent = '看山正在朗读…'
    } catch (error) {
      if (job.signal.aborted) return
      if (error.name === 'NotAllowedError') {
        this.resumeIndex = index
        this.fail('语音已准备好，请点「用看山音色朗读」播放。')
        return
      }
      const reason = error.name === 'TimeoutError' ? '看山语音合成等待超时。'
        : error.status === 429 ? '看山语音服务暂时达到调用限制。'
          : this.endpoint && error.status === 403 ? '这条回答的语音凭据已失效。' : '看山语音服务暂不可用。'
      this.fail(reason + (this.browserButton.hidden ? '可以先阅读回答。' : '可以点「用系统声音朗读」。'))
    }
  }

  readWithBrowser(job) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      this.fail('在线语音暂不可用，可以先阅读文字回答。')
      return
    }
    const utterance = new SpeechSynthesisUtterance(this.replyText)
    utterance.lang = 'zh-CN'
    utterance.rate = 0.85
    const chinese = window.speechSynthesis.getVoices().find(voice => voice.localService && /^zh[-_]/i.test(voice.lang))
    if (chinese) utterance.voice = chinese
    this.utterance = utterance
    this.browserButton.textContent = '停止系统朗读'
    utterance.onend = () => { if (this.job === job) this.stop() }
    utterance.onerror = () => {
      if (this.job === job) this.fail('系统声音暂时无法播放，可以先阅读回答。')
    }
    this.status.textContent = '正在使用系统声音朗读。'
    window.speechSynthesis.speak(utterance)
  }

  finishPart() {
    if (!this.job) return
    this.index += 1
    if (this.kind === 'reply' && this.index < this.parts.length) this.playPart(this.job)
    else this.stop()
  }
}

if (!customElements.get('kanshan-reply-voice')) customElements.define('kanshan-reply-voice', KanshanReplyVoice)
