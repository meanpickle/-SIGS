const form = document.querySelector('#science-search')
const status = document.querySelector('#science-status')
const list = document.querySelector('#science-results')
const submit = form.querySelector('button[type="submit"]')
const service = document.querySelector('#kanshan-chat').dataset.service

function resultCard(item) {
  let url
  try { url = new URL(item.url) } catch { return null }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
  const row = document.createElement('li')
  const link = document.createElement('a')
  link.href = url.href
  link.textContent = item.title
  link.target = '_blank'
  link.rel = 'noreferrer'
  const source = document.createElement('small')
  source.textContent = [item.author, url.hostname].filter(Boolean).join(' · ')
  row.append(link, source)
  if (item.summary) {
    const summary = document.createElement('p')
    summary.textContent = item.summary
    row.append(summary)
  }
  return row
}

submit.disabled = false
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  const data = new FormData(form)
  const query = data.get('query').trim()
  const scope = data.get('scope')
  if (!query) {
    status.textContent = '请输入想查的关键词。'
    return
  }
  submit.disabled = true
  list.replaceChildren()
  status.textContent = scope === 'web' ? '正在查询全网资料…' : '正在查询知乎站内资料…'
  try {
    const response = await fetch(`${service}/api/knowledge/search`, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query, scope}), signal: AbortSignal.timeout(17000),
    })
    const result = await response.json()
    if (!response.ok) {
      status.textContent = result.error || '暂时无法查询资料，请稍后再试。'
      return
    }
    const cards = result.items.map(resultCard).filter(Boolean)
    list.replaceChildren(...cards)
    status.textContent = cards.length ? `找到 ${cards.length} 条相关资料。` : '这次没有找到资料，可以换个关键词。'
  } catch (error) {
    status.textContent = error.name === 'TimeoutError' ? '资料查询连接超时，请稍后再试。' : '暂时无法连接资料查询，请稍后再试。'
  } finally {
    submit.disabled = false
  }
})
