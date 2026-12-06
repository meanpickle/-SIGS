import {useCallback, useEffect, useRef, useState} from 'react'
import programs from '../../docs/programs.json'
import science from './science-notes.json'
import {archiveInput} from './lib/archiveInput'

export const publicDemo = import.meta.env.MODE === 'public-demo'
const service = import.meta.env.VITE_DEMO_API || 'https://kanshan-companion-api.pages.dev'
export async function demoRequest(path, body, signal) {
  const request = body instanceof Blob ? {
    method: 'POST', headers: {'Content-Type': body.type},
    body,
  } : body ? {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  } : {}
  const response = await fetch(service + path, {
    ...request, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(95000)]) : AbortSignal.timeout(95000),
    redirect: 'error', credentials: 'omit', cache: 'no-store',
  })
  if (response.ok) return response
  const error = await response.json().catch(() => ({}))
  throw new Error(error.error || '在线服务暂时不可用，请稍后再试。')
}

export async function transcribeDemo(wav, signal) {
  const response = await demoRequest('/api/transcribe', wav, AbortSignal.any([signal, AbortSignal.timeout(35000)]))
  const {text} = await response.json()
  return typeof text === 'string' ? text.trim() : ''
}

export function readDemoHealth(signal) {
  return demoRequest('/health', null, signal).then(response => response.json())
}

const normalizeSongText = value => value.normalize('NFKC').toLowerCase().replace(/[\s《》「」『』【】（）()“”‘’"'，。！？!?、·-]/gu, '')

export function resolveSongRequest(text) {
  const command = text.trim().match(/^(?:(?:请|麻烦|现在|给我|帮我)\s*)?(?:播放歌曲|播放|放一首|放一下|放|来一首|我要听|我想听|想听|听一下|点播)\s*(.*?)\s*$/u)
  if (!command) return null
  const query = normalizeSongText(command[1]
    .replace(/^(?:歌曲|歌|音乐|曲子|一下|一首)\s*/u, '')
    .replace(/(?:这首歌|这首|歌曲|音乐|曲子|歌|一首|一下|吧|给我)$/u, ''))
  const songs = programs.filter(item => item.category === 'song')
  const item = query && (songs.find(song => normalizeSongText(song.title) === query)
    || songs.find(song => normalizeSongText(song.title).includes(query)))
  return {handled: true, item: item || null}
}

export async function searchDemo(query, scope, signal) {
  if (scope === 'local') {
    const items = science.flatMap(({topic, source, fact}) => {
      const [title, url] = source.split(/ (?=https:\/\/)/)
      return title.includes(query) || fact.includes(query) || new RegExp(topic).test(query)
        ? [{title, url, summary: fact, author: '本地科普资料'}] : []
    })
    return [{source: scope, status: 'ok', items}]
  }
  return Promise.all((scope === 'both' ? ['zhihu', 'web'] : [scope]).map(async source => {
    try {
      const response = await demoRequest('/api/knowledge/search', {query, scope: source}, signal)
      const {items} = await response.json()
      return {source, status: 'ok', items}
    } catch (error) {
      if (scope !== 'both' || signal.aborted) throw error
      return {source, status: 'unavailable', items: [], message: error.message}
    }
  }))
}

const greeting = '咱们说会儿话，还是听一段喜欢的曲子？'
const eventText = {SENT: '演示求助已发出。', DELIVERED: '家人端已收到演示求助。',
  ACKNOWLEDGED: '演示家人已接手。', RESOLVED: '这次演示求助已结束。'}
const transition = {SOS_RECEIPT: ['SENT', 'DELIVERED'], SOS_ACK: ['DELIVERED', 'ACKNOWLEDGED'],
  SOS_RESOLVE: ['ACKNOWLEDGED', 'RESOLVED']}
const timestamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ')

export function usePublicDemo(onElder, onChild) {
  const current = useRef({onElder, onChild})
  current.current = {onElder, onChild}
  const request = useRef(null)
  const event = useRef(null)
  const previousTurn = useRef(null)
  const archiveContext = useRef({})
  const sequence = useRef(0)
  const [archived, setArchived] = useState(null)

  const show = useCallback((speech_text, card_type = 'QUICK_MENU', card = {}, extra = {}) => {
    current.current.onElder({type: 'ELDER_RENDER', pet_mood: 'idle', speech_text,
      ui_card: {card_type, ...card}, ...extra})
  }, [])

  useEffect(() => {
    if (!publicDemo) return
    show(greeting, 'QUICK_MENU', {}, {sampleSpeech: true})
    return () => request.current?.abort()
  }, [show])

  function showEvent(row) {
    current.current.onChild({...row, type: 'SOS_ALERT'})
    show(eventText[row.status], row.status === 'RESOLVED' ? 'QUICK_MENU' : 'SOS_ALERT', {event: row})
  }

  function feed(feed_type, data) {
    current.current.onChild({type: 'CHILD_FEED_UPDATE', feed_type, data})
  }

  function sendChild(packet) {
    const step = transition[packet.type]
    if (step && event.current?.id === packet.event_id && event.current.status === step[0]) {
      event.current = {...event.current, status: step[1]}
      showEvent(event.current)
    }
    return true
  }

  function play(category, id, after) {
    const items = programs.filter(item => item.category === category)
    const index = items.findIndex(item => item.id === after)
    const item = id ? items.find(entry => entry.id === id) : items[(index + 1) % items.length]
    if (item) show('来听《' + item.title + '》。', 'MEDIA_PLAYER', {item, media_url: item.url})
  }

  async function ask(text, controller) {
    try {
      const response = await demoRequest('/api/reply', {question: text, previous: previousTurn.current}, controller.signal)
      const {reply, speechTicket} = await response.json()
      if (!controller.signal.aborted) {
        previousTurn.current = {question: text, reply: reply.slice(0, 600)}
        show(reply, 'NONE', {}, {speechTicket, onlineReply: true})
      }
    } catch (error) {
      if (!controller.signal.aborted) show(error.message, 'NONE')
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  function sendElder(packet) {
    if (packet.type === 'SOS_TRIGGER') {
      request.current?.abort()
      request.current = null
      event.current = {id: ++sequence.current, status: 'SENT', created_at: timestamp(),
        trigger_text: '王奶奶按下了演示求助按钮。'}
      showEvent(event.current)
      return true
    }
    if (packet.type === 'USER_MESSAGE') {
      if (request.current || event.current && event.current.status !== 'RESOLVED') return false
      const {plans, stories, context} = archiveInput(packet.text, new Date(), archiveContext.current)
      archiveContext.current = context
      const record = item => ({...item, id: crypto.randomUUID(), created_at: timestamp()})
      const planRows = plans.map(record)
      const storyRows = stories.map(record)
      for (const plan of planRows) feed('PLAN', plan)
      for (const story of storyRows) feed('PRIVATE_STORY', story)
      setArchived(planRows.length || storyRows.length ? {
        plans: planRows.length, stories: storyRows.length,
        planId: planRows[0]?.id, storyId: storyRows[0]?.id,
      } : null)
      const controller = new AbortController()
      request.current = controller
      void ask(packet.text, controller)
      return true
    }
    const {action, payload = {}} = packet
    if (action === 'DND') current.current.onElder({type: 'SETTINGS', dnd: payload.enabled})
    if (['MENU', 'CATALOG', 'PLAY', 'MEDIA_NEXT'].includes(action)) {
      request.current?.abort()
      request.current = null
    }
    if (action === 'MENU') show(greeting)
    if (action === 'CATALOG') {
      show('想听哪一段？', 'CATALOG', {category: payload.category,
        items: programs.filter(item => item.category === payload.category)})
    }
    if (action === 'PLAY' || action === 'MEDIA_NEXT') play(payload.category, payload.id, payload.after)
    return true
  }

  function showAfternoonCare() {
    if (event.current && event.current.status !== 'RESOLVED') return false
    request.current?.abort()
    request.current = null
    show('王阿姨，喝口水休息一下吧。想听什么节目？')
    return true
  }

  return {elder: {online: true, send: sendElder}, child: {online: true, send: sendChild}, showAfternoonCare, archived}
}
