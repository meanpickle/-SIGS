import {useEffect, useRef, useState} from 'react'
import {stopSpeech} from '../speech'

const errorMessages = {
  'not-allowed': '麦克风未获授权。请在浏览器地址栏允许麦克风，再点一次说话。',
  'service-not-allowed': '当前浏览器未开放听写服务，可以用键盘听写或打字。',
  'audio-capture': '没有收到麦克风输入，请检查录音设备，或先打字。',
  network: '浏览器连不上听写服务，可以用键盘听写或打字。',
  'no-speech': '没有听清，请再说一次，或先打字。',
  'language-not-supported': '当前浏览器的听写服务不支持中文，可以先打字。',
}
const emptyAudio = errorMessages['no-speech']

export default function useVoice(onText, onStatus, showText) {
  const [phase, setPhase] = useState('idle')
  const [heard, setHeard] = useState('')
  const live = useRef(null)
  const callbacks = useRef({})
  callbacks.current = {onText, onStatus, showText}

  function finish(session, {cancel = false, message = '', abort = false} = {}) {
    if (live.current !== session) return
    live.current = null
    clearTimeout(session.timer)
    if (abort) {
      try { session.recognition.abort() } catch {}
    }
    setPhase('idle')
    setHeard('')
    callbacks.current.onStatus(false)
    if (cancel) return
    const text = session.finalText.trim()
    if (!message && text) {
      callbacks.current.onText(text)
    } else {
      callbacks.current.showText(message || (session.preview
        ? '保留了听到的文字，请检查后发送。' : emptyAudio), session.preview.trim() || text)
    }
  }

  function arm(session, ms, callback) {
    clearTimeout(session.timer)
    session.timer = setTimeout(() => {
      if (live.current === session) callback()
    }, ms)
  }

  function stop(send = false) {
    const session = live.current
    if (!session) return
    if (!send) {
      finish(session, {cancel: true, abort: true})
      return
    }
    if (session.stopping) return
    session.stopping = true
    setPhase('finishing')
    arm(session, 5000, () => finish(session, {abort: true}))
    try {
      session.recognition.stop()
    } catch {
      finish(session, {abort: true})
    }
  }

  function start() {
    if (live.current) {
      stop(true)
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!window.isSecureContext || !Recognition) {
      callbacks.current.showText('当前页面无法使用浏览器听写，可以用键盘听写或打字。')
      return
    }

    let recognition
    try {
      recognition = new Recognition()
      recognition.lang = 'zh-CN'
      recognition.continuous = false
      recognition.interimResults = true
    } catch {
      callbacks.current.showText('无法启用听写，可以用键盘听写或打字。')
      return
    }

    stopSpeech()
    const session = {recognition, finalText: '', preview: '', stopping: false}
    live.current = session
    setPhase('starting')
    callbacks.current.onStatus(true)
    arm(session, 30000, () => finish(session, {
      abort: true, message: '麦克风连接超时，请检查浏览器权限后重试。',
    }))

    recognition.onstart = () => {
      if (live.current !== session || session.stopping) return
      setPhase('listening')
      arm(session, 15000, () => stop(true))
    }
    recognition.onspeechstart = () => {
      if (live.current === session && !session.stopping) arm(session, 45000, () => stop(true))
    }
    recognition.onspeechend = () => {
      if (live.current === session && !session.stopping) arm(session, 3500, () => stop(true))
    }
    recognition.onresult = event => {
      if (live.current !== session) return
      const results = Array.from(event.results)
      session.preview = results.map(result => result[0]?.transcript || '').join('')
      session.finalText = results.filter(result => result.isFinal)
        .map(result => result[0]?.transcript || '').join('')
      setHeard(session.preview)
    }
    recognition.onend = () => finish(session)
    recognition.onnomatch = () => finish(session, {message: emptyAudio, abort: true})
    recognition.onerror = event => {
      finish(session, {message: errorMessages[event.error] || '听写中断了，请重试，或先打字。', abort: true})
    }
    try {
      recognition.start()
    } catch (error) {
      const message = error.name === 'NotAllowedError' ? errorMessages['not-allowed']
        : '无法开始听写，可以用键盘听写或打字。'
      finish(session, {message, abort: true})
    }
  }

  useEffect(() => () => {
    const session = live.current
    if (!session) return
    live.current = null
    clearTimeout(session.timer)
    try { session.recognition.abort() } catch {}
    callbacks.current.onStatus(false)
  }, [])

  return {start, stop, phase, listening: phase !== 'idle', heard}
}
