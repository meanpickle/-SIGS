import {useEffect, useRef, useState} from 'react'
import {readDemoHealth, transcribeDemo} from '../publicDemo'
import {stopSpeech} from '../speech'

const sampleRate = 16000
const recordingTime = 18000

async function wavFromRecording(recording) {
  const context = new OfflineAudioContext(1, 1, sampleRate)
  const audio = await context.decodeAudioData(await recording.arrayBuffer())
  const channels = Array.from({length: audio.numberOfChannels}, (_, index) => audio.getChannelData(index))
  const samples = Math.min(audio.length, sampleRate * 20)
  const buffer = new ArrayBuffer(44 + samples * 2)
  const view = new DataView(buffer)
  const label = (offset, text) => Array.from(text, (character, index) =>
    view.setUint8(offset + index, character.charCodeAt(0)))
  label(0, 'RIFF')
  view.setUint32(4, buffer.byteLength - 8, true)
  label(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  label(36, 'data')
  view.setUint32(40, samples * 2, true)
  for (let index = 0; index < samples; index++) {
    const mean = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length
    view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, mean)) * 32767), true)
  }
  return new Blob([buffer], {type: 'audio/wav'})
}

function release(session) {
  clearTimeout(session.timer)
  session.stream?.getTracks().forEach(track => track.stop())
}

export default function useCloudVoice(enabled, onText, onStatus, showText) {
  const [ready, setReady] = useState(false)
  const [phase, setPhase] = useState('idle')
  const live = useRef(null)
  const callbacks = useRef({})
  callbacks.current = {onText, onStatus, showText}

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    readDemoHealth(controller.signal).then(health => {
      if (!controller.signal.aborted) setReady(health.transcriptionReady === true)
    }).catch(() => {})
    return () => controller.abort()
  }, [enabled])

  function finish(session, error, text) {
    if (live.current !== session) return
    live.current = null
    session.controller.abort()
    release(session)
    setPhase('idle')
    callbacks.current.onStatus(false)
    if (error) callbacks.current.showText(error)
    if (text) callbacks.current.onText(text)
  }

  function stop(send = false) {
    const session = live.current
    if (!session) return
    if (!send) {
      finish(session)
      return
    }
    if (session.recorder?.state !== 'recording') return
    clearTimeout(session.timer)
    setPhase('finishing')
    session.recorder.stop()
  }

  async function start() {
    if (live.current) {
      stop(true)
      return
    }
    stopSpeech()
    const session = {controller: new AbortController()}
    live.current = session
    setPhase('starting')
    callbacks.current.onStatus(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {
        channelCount: 1, echoCancellation: true, noiseSuppression: true,
      }})
      session.stream = stream
      if (live.current !== session) {
        release(session)
        return
      }
      if (stream.getAudioTracks().length === 0) {
        finish(session, '没有检测到麦克风，请检查设备。')
        return
      }
      const recorder = new MediaRecorder(stream)
      session.recorder = recorder
      const chunks = []
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onerror = () => finish(session, '录音中断了，请再试一次。')
      recorder.onstop = async () => {
        if (live.current !== session) return
        setPhase('finishing')
        release(session)
        const recording = new Blob(chunks, {type: recorder.mimeType})
        if (!recording.size) {
          finish(session, '没有录到声音，请再说一次。')
          return
        }
        let wav
        try {
          wav = await wavFromRecording(recording)
        } catch {
          finish(session, '这个浏览器未能处理录音，可以使用键盘听写或打字。')
          return
        }
        if (live.current !== session) return
        if (wav.size < 8044) {
          finish(session, '说得太短了，请再说一次。')
          return
        }
        try {
          const text = await transcribeDemo(wav, session.controller.signal)
          finish(session, text ? null : '没有听清，请再说一次。', text)
        } catch (error) {
          finish(session, error.name === 'TimeoutError' ? '在线听写超时，请再试一次。'
            : error.message || '在线听写暂时不可用。')
        }
      }
      recorder.start()
      setPhase('listening')
      session.timer = setTimeout(() => stop(true), recordingTime)
    } catch (error) {
      const message = error.name === 'NotAllowedError' || error.name === 'SecurityError'
        ? '麦克风未获授权。请允许麦克风，或在独立浏览器中打开后重试。'
        : error.name === 'NotFoundError' || error.name === 'NotReadableError'
          ? '无法读取麦克风，请检查录音设备是否已连接或被其他程序占用。'
          : '无法开始录音，可以用键盘听写或打字。'
      finish(session, message)
    }
  }

  useEffect(() => () => {
    const session = live.current
    if (!session) return
    live.current = null
    session.controller.abort()
    release(session)
  }, [])

  const supported = Boolean(enabled && window.isSecureContext && navigator.mediaDevices?.getUserMedia
    && window.MediaRecorder && window.OfflineAudioContext)
  return {available: ready && supported, start, stop, phase, listening: phase !== 'idle', heard: ''}
}
