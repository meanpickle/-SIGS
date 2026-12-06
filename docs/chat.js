import './kanshan-voice.js'
import {isPlayingProgram, pauseProgram, programCommand} from './programs.js'
import {findScienceNote, scienceSource} from './science.js'

const form = document.querySelector('#kanshan-chat')
const status = document.querySelector('#kanshan-chat-status')
const output = document.querySelector('#kanshan-chat-reply')
const voice = document.querySelector('#reply-voice')
const submit = form.querySelector('button[type="submit"]')
const questionInput = form.elements.question
const mic = form.querySelector('#kanshan-mic')
const room = document.querySelector('kanshan-room')
const service = form.dataset.service
const offlineHint = '在线问答暂未连接，可以先问「月亮为什么有时圆、有时弯？」或「为什么会有回声？」。'
let ready = false
let recognition
let thinking = false

function updateRoom() {
  const mode = recognition ? 'listen' : thinking ? 'work' : isPlayingProgram() ? 'music' : ''
  if (mode === room.getAttribute('mode')) return
  if (mode) room.setAttribute('mode', mode)
  else if (room.hasAttribute('mode')) room.removeAttribute('mode')
}

document.querySelector('#programs').addEventListener('program-playback', () => {
  if (isPlayingProgram()) {
    finishListening()
    voice.stop()
  }
  updateRoom()
})
voice.addEventListener('voice-start', () => {
  finishListening()
  pauseProgram()
})

function finishListening() {
  const active = recognition
  recognition = undefined
  active?.abort()
  mic.setAttribute('aria-pressed', 'false')
  mic.textContent = '说话'
  updateRoom()
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
if (SpeechRecognition && window.isSecureContext) {
  mic.hidden = false
  mic.addEventListener('click', () => {
    if (recognition) {
      recognition.stop()
      return
    }
    voice.stop()
    pauseProgram()
    const active = new SpeechRecognition()
    active.lang = 'zh-CN'
    active.onresult = event => {
      if (recognition !== active) return
      const text = event.results[event.resultIndex][0].transcript.trim()
      if (!text) return
      questionInput.value = text.slice(0, 200).replace(/[\uD800-\uDBFF]$/, '')
      finishListening()
      form.requestSubmit()
    }
    active.onend = () => {
      if (recognition !== active) return
      finishListening()
      status.textContent = '没有听清，请再说一遍或打字。'
    }
    active.onerror = event => {
      if (recognition !== active) return
      finishListening()
      status.textContent = ['not-allowed', 'service-not-allowed'].includes(event.error)
        ? '请允许使用麦克风，或直接打字。' : '这次听写没能完成，可以打字或再试一次。'
    }
    recognition = active
    try {
      active.start()
      mic.setAttribute('aria-pressed', 'true')
      mic.textContent = '结束说话'
      status.textContent = '看山正在听…'
      updateRoom()
    } catch {
      finishListening()
      status.textContent = '暂时无法打开麦克风，可以直接打字。'
    }
  })
}

async function checkHealth() {
  try {
    const response = await fetch(service + '/health', {cache: 'no-store', signal: AbortSignal.timeout(8000)})
    if (!response.ok) return false
    const health = await response.json()
    return health.ready === true
  } catch {
    return false
  }
}

function showReply(text, label, ticket) {
  output.textContent = text
  output.hidden = false
  status.textContent = label
  const endpoint = ticket ? new URL('/api/speech', service) : null
  if (endpoint) endpoint.searchParams.set('ticket', ticket)
  voice.setReply(text, true, endpoint?.href)
}

async function showScienceNote(question) {
  const note = await findScienceNote(question).catch(() => null)
  if (!note) return false
  showReply(note.fact, '来自项目内置科普资料。')
  output.append(document.createElement('br'), scienceSource(note))
  return true
}

let healthCheck = checkHealth()
healthCheck.then(available => {
  ready = available
  if (!thinking && !recognition && status.textContent === '正在连接问答服务…') {
    status.textContent = ready ? '' : offlineHint
  }
})
submit.disabled = false

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  const question = questionInput.value.trim()
  if (!question) {
    status.textContent = '请输入想问的问题。'
    return
  }

  finishListening()
  voice.clear()
  submit.disabled = true
  mic.disabled = true
  thinking = true
  updateRoom()
  status.textContent = '看山正在想…'
  output.hidden = true
  try {
    const command = await programCommand(question)
    if (command) {
      status.textContent = command
      return
    }
    if (!ready) {
      if (await showScienceNote(question)) return
      ready = await healthCheck
      if (!ready) {
        healthCheck = checkHealth()
        status.textContent = offlineHint
        return
      }
    }
    const response = await fetch(`${service}/api/reply`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({question}),
      signal: AbortSignal.timeout(22000),
    })
    const result = await response.json()
    if (!response.ok || !result.reply) {
      if (response.status === 429 || response.status >= 500) {
        if (response.status !== 429) {
          ready = false
          healthCheck = checkHealth()
        }
        if (await showScienceNote(question)) return
      }
      status.textContent = result.error || '暂时没有收到回复，请稍后再试。'
      return
    }
    showReply(result.reply, '看山回复了。', result.speechTicket)
  } catch {
    if (!(await showScienceNote(question))) status.textContent = '网络暂时不通，请稍后再试。'
  } finally {
    submit.disabled = false
    mic.disabled = false
    thinking = false
    updateRoom()
  }
})
