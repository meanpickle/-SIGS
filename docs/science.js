const form = document.querySelector('#science-search')
const query = form.querySelector('input')
const status = document.querySelector('#science-status')
const list = document.querySelector('#science-results')
let notes

function readNotes() {
  if (!notes) {
    notes = fetch(new URL('./science-notes.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Science notes unavailable')
      return response.json()
    }).catch(error => {
      notes = undefined
      throw error
    })
  }
  return notes
}

export async function findScienceNote(question) {
  const entries = await readNotes()
  return entries.find(item => new RegExp(item.topic, 'u').test(question))
}

export function scienceSource(note) {
  const [name, url] = note.source.split(/ (?=https:\/\/)/)
  const link = document.createElement('a')
  link.href = url
  link.textContent = name
  return link
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  const text = query.value.trim().toLocaleLowerCase('zh-CN')
  if (!text) return
  list.replaceChildren()
  status.textContent = '正在查找…'
  try {
    const entries = await readNotes()
    const tokens = text.split(/\s+/)
    const results = entries.filter(item => tokens.every(token =>
      `${item.fact} ${item.source}`.toLocaleLowerCase('zh-CN').includes(token)
      || new RegExp(item.topic, 'u').test(token)))
    for (const note of results) {
      const row = document.createElement('li')
      const fact = document.createElement('p')
      fact.textContent = note.fact
      row.append(fact, scienceSource(note))
      list.append(row)
    }
    status.textContent = results.length ? `找到 ${results.length} 条资料。` : '暂未收录相关资料。可以试试「月相」或「回声」。'
  } catch {
    status.textContent = '科普资料暂未加载成功，请重试。'
  }
})
