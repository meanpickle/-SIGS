let current = null

export function stopSpeech() {
  current?.cancel()
  window.speechSynthesis?.cancel()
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
      if (controller.signal.aborted || !window.speechSynthesis) return
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'zh-CN'
      utterance.rate = .85
      window.speechSynthesis.speak(utterance)
    }
  }

  void play()
  return () => {
    if (current === request) stopSpeech()
  }
}
