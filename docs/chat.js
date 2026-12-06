import './kanshan-voice.js'

const form = document.querySelector('#kanshan-chat')
const status = document.querySelector('#kanshan-chat-status')
const output = document.querySelector('#kanshan-chat-reply')
const voice = document.querySelector('#reply-voice')
const submit = form.querySelector('button[type="submit"]')
const service = form.dataset.service
const offlineHint = '在线问答暂未连接，可以先问「月亮为什么有时圆、有时弯？」或「为什么会有回声？」。'
let ready = false
let notes

async function checkHealth() {
  try {
    const response = await fetch(service + '/health', {cache: 'no-store', signal: AbortSignal.timeout(8000)})
    if (!response.ok) return false
    const health = await response.json()
    voice.setTeamAvailable(health.teamSpeech === true)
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
  if (!notes) {
    const response = await fetch(new URL('./science-notes.json', import.meta.url))
    if (!response.ok) return false
    notes = await response.json()
  }
  const note = notes.find(item => new RegExp(item.topic, 'u').test(question))
  if (!note) return false
  showReply(note.fact, '来自项目内置科普资料。')
  const [title, url] = note.source.split(/ (?=https:\/\/)/)
  const source = document.createElement('a')
  source.href = url
  source.textContent = title
  output.append(document.createElement('br'), source)
  return true
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  const question = new FormData(form).get('question').trim()
  if (!question) {
    status.textContent = '请输入想问的问题。'
    return
  }

  voice.clear()
  submit.disabled = true
  status.textContent = '看山正在想…'
  output.hidden = true
  try {
    if (!ready) {
      if (await showScienceNote(question)) return
      ready = await checkHealth()
      if (!ready) {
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
      if (response.status === 503) ready = false
      status.textContent = result.error || '暂时没有收到回复，请稍后再试。'
      return
    }
    showReply(result.reply, '看山回复了。', result.speechTicket)
  } catch {
    status.textContent = '网络暂时不通，请稍后再试。'
  } finally {
    submit.disabled = false
  }
})

checkHealth().then(available => {
  ready = available
  status.textContent = ready ? '' : offlineHint
  submit.disabled = false
})
