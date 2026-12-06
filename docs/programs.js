const section = document.querySelector('#programs')
const list = section.querySelector('#program-list')
const search = section.querySelector('#program-search')
const status = section.querySelector('#program-status')
const player = section.querySelector('#program-player')
const title = section.querySelector('#program-title')
const credit = section.querySelector('#program-credit')
const source = section.querySelector('#program-source')
const external = section.querySelector('#program-external')
const importer = section.querySelector('#program-import')
const importLabel = section.querySelector('#program-import-label')
const audio = player.querySelector('audio')
const video = player.querySelector('video')
const categories = [...section.querySelectorAll('[data-category]')]
const imported = []
let recordings = []
let category = 'song'
let selected
let media
let loadFailed = false

const normalize = text => text.trim().normalize('NFKC').toLocaleLowerCase('zh-CN')
const programs = () => [...recordings, ...imported]
const choices = () => programs().filter(track => track.category === category)

function render() {
  for (const button of categories) button.setAttribute('aria-pressed', String(button.dataset.category === category))
  const query = normalize(search.value)
  const tracks = choices().filter(track => normalize(`${track.title} ${track.credit} ${track.artist || ''}`).includes(query))
  list.replaceChildren(...tracks.map(track => {
    const row = document.createElement('li')
    const button = document.createElement('button')
    const name = document.createElement('span')
    const description = document.createElement('small')
    button.type = 'button'
    button.dataset.track = track.id
    if (track === selected) button.setAttribute('aria-current', 'true')
    name.textContent = track.title
    description.textContent = track.credit
    button.append(name, description)
    button.addEventListener('click', () => playTrack(track))
    row.append(button)
    return row
  }))
  importLabel.hidden = category !== 'song'
  external.hidden = !query || tracks.length > 0 || category !== 'song'
  if (!external.hidden) {
    const url = new URL('https://y.qq.com/n/ryqq/search')
    url.searchParams.set('w', search.value.trim())
    external.href = url.href
  }
  status.textContent = loadFailed ? '节目单暂未加载成功，可以刷新网页重试。'
    : tracks.length ? `共 ${tracks.length} 段节目。` : '没有找到这个节目。'
}

function setCategory(next, query = '') {
  category = next
  search.value = query
  render()
}

function attribution(track) {
  source.replaceChildren()
  if (!track.source) return
  const original = document.createElement('a')
  original.href = track.source
  original.textContent = '原录音'
  source.append(track.artist ? `${track.artist} · ` : '', original)
  if (track.license_url) {
    const license = document.createElement('a')
    license.href = track.license_url
    license.textContent = track.license
    source.append(' · ', license)
  } else {
    source.append(` · ${track.license}`)
  }
  source.append(` · ${track.change}`)
}

function playCurrent() {
  const current = media
  const track = selected
  current.play().catch(error => {
    if (selected !== track || error.name === 'AbortError') return
    status.textContent = error.name === 'NotAllowedError'
      ? '请点播放器里的播放键。' : '没有打开这段节目，请换一段。'
  })
}

function playTrack(track) {
  const focused = list.contains(document.activeElement)
  const previous = media
  previous?.pause()
  previous?.removeAttribute('src')
  previous?.load()
  selected = track
  media = track.category === 'opera' ? video : audio
  audio.hidden = media !== audio
  video.hidden = media !== video
  player.hidden = false
  title.textContent = track.title
  credit.textContent = track.credit
  attribution(track)
  media.setAttribute('aria-label', track.title)
  media.src = track.localUrl || new URL(`.${track.url}`, import.meta.url).href
  if (category !== track.category) setCategory(track.category)
  else for (const button of list.querySelectorAll('button')) {
    if (button.dataset.track === track.id) button.setAttribute('aria-current', 'true')
    else button.removeAttribute('aria-current')
  }
  if (focused) media.focus()
  playCurrent()
}

function nextTrack() {
  if (!selected) return false
  const tracks = programs().filter(track => track.category === selected.category)
  playTrack(tracks[(tracks.indexOf(selected) + 1) % tracks.length])
  return true
}

for (const button of categories) button.addEventListener('click', () => setCategory(button.dataset.category))
search.addEventListener('input', render)
section.querySelector('#program-next').addEventListener('click', nextTrack)
for (const element of [audio, video]) {
  for (const event of ['play', 'playing', 'pause', 'ended', 'error']) {
    element.addEventListener(event, () => {
      if (media !== element) return
      if (event === 'playing') status.textContent = `正在播放《${selected.title}》。`
      if (event === 'error' && element.error) status.textContent = '没有打开这段节目，请换一段。'
      section.dispatchEvent(new Event('program-playback'))
    })
  }
}

importer.addEventListener('change', () => {
  let accepted = 0
  const files = [...importer.files]
  for (const file of files) {
    if (!/\.(mp3|m4a|wav|ogg|flac)$/i.test(file.name) || file.size > 64 * 1024 * 1024 || !file.size) continue
    const localUrl = URL.createObjectURL(file)
    imported.push({id: `local-${imported.length}`, category: 'song', title: file.name.replace(/\.[^.]+$/, ''),
      credit: '此设备上的录音', localUrl})
    accepted += 1
  }
  importer.value = ''
  setCategory('song')
  const skipped = files.length - accepted
  status.textContent = `已添加 ${accepted} 首。${skipped ? `有 ${skipped} 个文件格式或大小不符合要求。` : ''}`
})
window.addEventListener('pagehide', event => {
  if (!event.persisted) for (const track of imported) URL.revokeObjectURL(track.localUrl)
})

const loaded = fetch(new URL('./programs.json', import.meta.url))
  .then(response => {
    if (!response.ok) throw new Error('Program catalog unavailable')
    return response.json()
  })
  .then(result => { recordings = result })
  .catch(() => { loadFailed = true })
  .finally(render)

export function isPlayingProgram() {
  return Boolean(media && !media.paused && !media.ended && !media.error)
}

export function pauseProgram() {
  media?.pause()
}

export async function programCommand(text) {
  const command = text.trim().replace(/^[\s，。！？,.!?]+|[\s，。！？,.!?]+$/g, '')
  const control = /^(?:请|帮我|给我)?(暂停(?:播放)?|停止播放|继续播放|恢复播放|下一首|下一段|换一首|换个节目)(?:吧|音乐|这首歌)?$/.exec(command)?.[1]
  if (control) {
    if (!media) return '请先选一段节目。'
    if (/^暂停|^停止/.test(control)) {
      pauseProgram()
      return '已暂停节目。'
    }
    if (/^继续|^恢复/.test(control)) playCurrent()
    else nextTrack()
    return `已选播《${selected.title}》。`
  }

  if (/^(?:请)?(?:不要|别|不想)|为什么|怎么|如何|是什么|介绍|谁写|谁唱|由来|作者|背景/.test(command)) return ''
  const request = /^(?:请|帮我|给我)?(?:我想|我要)?(?:播放|点播|点一首|来一首|来一段|放一首|听一首|听一段|放|听|看)(.+)$/.exec(command)
  const catalog = /^(?:点歌听曲|点歌|选曲|选歌|节目单|歌单|曲库|听曲|听歌|听点歌|听音乐|听评书|看戏曲|听评书小说|看戏曲电视|有哪些歌|能听什么)$/.test(command)
  await loaded
  const normalized = normalize(command)
  const requestedTitle = normalize(request?.[1].replace(/^[《「“]/, '') || '')
  const track = programs().find(item => normalized === normalize(item.title)
    || requestedTitle.startsWith(normalize(item.title)))
  if (track) {
    playTrack(track)
    return `已选播《${track.title}》。`
  }
  const requestedCategory = /评书|小说/.test(command) ? 'story' : /戏曲|看戏/.test(command) ? 'opera' : 'song'
  if (!catalog && !/^(?:请|帮我|给我)?(?:播放|点播|点一首|来一首|来一段|放一首|听一首|听一段)/.test(command)) return ''
  const query = catalog ? '' : request?.[1].replace(/[《》「」“”]/g, '').replace(/(?:吧|谢谢)$/, '').trim() || ''
  setCategory(requestedCategory, query)
  section.scrollIntoView({block: 'start'})
  return query ? `已在节目单中查找「${query}」。` : '已打开节目单，可以选一段播放。'
}
