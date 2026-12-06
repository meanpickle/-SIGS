let current = null

export function stopSpeech() {
  current?.cancel()
  window.speechSynthesis?.cancel()
}

function chineseUtterance(text) {
  const utterance = new window.SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = .85
  const voices = window.speechSynthesis.getVoices().filter(voice => /^zh([-_]|$)/i.test(voice.lang))
  const voice = voices.find(voice => voice.localService && /^zh[-_]CN$/i.test(voice.lang))
    || voices.find(voice => /^zh[-_]CN$/i.test(voice.lang)) || voices[0]
  if (voice) utterance.voice = voice
  return utterance
}

export function speakWithSystem(text, {onStart, onEnd, onError} = {}) {
  stopSpeech()
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    onError?.('当前浏览器没有系统朗读功能。')
    return
  }
  let utterance
  try {
    utterance = chineseUtterance(text)
  } catch {
    onError?.('系统语音未能准备好。')
    return
  }
  const playback = {cancel() {
    if (current !== playback) return
    current = null
    window.speechSynthesis.cancel()
    onEnd?.()
  }}
  function finish() {
    if (current !== playback) return false
    current = null
    onEnd?.()
    return true
  }
  current = playback
  utterance.onstart = () => { if (current === playback) onStart?.() }
  utterance.onend = finish
  utterance.onerror = event => {
    if (finish() && !['canceled', 'interrupted'].includes(event.error)) {
      onError?.('系统语音未能播放，请点「用系统语音朗读」重试。')
    }
  }
  try {
    window.speechSynthesis.speak(utterance)
  } catch {
    if (finish()) onError?.('系统语音未能播放。')
  }
  return playback.cancel
}

export function speak(text) {
  stopSpeech()
  const controller = new AbortController()
  let audio
  let objectUrl
  const request = {
    cancel() {
      controller.abort()
      releaseAudio()
      if (current === request) current = null
    },
  }
  current = request

  function releaseAudio() {
    audio?.pause()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    audio = null
    objectUrl = null
  }

  async function play() {
    try {
      const result = await fetch('/api/speech', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text}),
        signal: controller.signal,
      })
      if (!result.ok) throw new Error('Speech synthesis unavailable')
      const blob = await result.blob()
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      audio = new Audio(objectUrl)
      audio.addEventListener('ended', request.cancel, {once: true})
      await audio.play()
    } catch {
      releaseAudio()
      if (controller.signal.aborted || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return
      window.speechSynthesis.speak(chineseUtterance(text))
    }
  }

  void play()
  return () => {
    if (current === request) stopSpeech()
  }
}
