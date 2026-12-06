const form = document.querySelector('#kanshan-chat')
const status = document.querySelector('#kanshan-chat-status')
const output = document.querySelector('#kanshan-chat-reply')
const submit = form.querySelector('button[type="submit"]')
const service = 'https://kanshan-replies.pczhou561.chatgpt.site'

async function enableChat() {
  try {
    const response = await fetch(`${service}/health`, {signal: AbortSignal.timeout(8000)})
    if (!response.ok || !(await response.json()).ready) throw new Error()
    status.textContent = ''
    submit.disabled = false
  } catch {
    status.textContent = '在线问答暂不可用，请稍后刷新页面再试。'
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  const question = new FormData(form).get('question').trim()
  if (!question) {
    status.textContent = '请输入想问的问题。'
    return
  }

  submit.disabled = true
  status.textContent = '看山正在想…'
  output.hidden = true
  try {
    const response = await fetch(`${service}/api/reply`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({question}),
      signal: AbortSignal.timeout(22000),
    })
    const result = await response.json()
    if (!response.ok || !result.reply) {
      status.textContent = result.error || '暂时没有收到回复，请稍后再试。'
      return
    }
    output.textContent = result.reply
    output.hidden = false
    status.textContent = '看山回复了。'
  } catch {
    status.textContent = '网络暂时不通，请稍后再试。'
  } finally {
    submit.disabled = false
  }
})

enableChat()
