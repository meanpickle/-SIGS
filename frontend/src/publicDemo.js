import {useCallback, useEffect, useRef, useState} from 'react'
import programs from '../../docs/programs.json'
import science from './science-notes.json'
import {archiveInput} from './lib/archiveInput'

export const publicDemo = import.meta.env.MODE === 'public-demo'
const service = import.meta.env.VITE_DEMO_API || 'https://kanshan-companion-api.pages.dev'
let reviewCode = ''

export function setReviewCode(value) { reviewCode = value.trim() }

export async function demoRequest(path, body, signal) {
  const request = body instanceof Blob ? {
    method: 'POST', headers: {'Content-Type': body.type, ...(reviewCode && {'X-Review-Code': reviewCode})},
    body,
  } : body ? {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...body, ...(reviewCode && {reviewCode})}),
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

const normalizeSongText = value => value.normalize('NFKC').toLowerCase().replace(/[\\s《》「」『』【】（）()“”‘’"'，。！？!?、·-]/gu, '')

export function resolveSongRequest(text) {
  const command = text.trim().match(/^(?:(?:请|麻烦|现在|给我|帮我)\\s*)?(?:播放歌曲|播放|放一首|放一下|放|来一首|我要听|我想听|想听|听一下|点播)\\s*(.*?)\\s*$/u)
  if (!command) return null
  const query = normalizeSongText(command[1]
    .replace(/^(?:歌曲|歌|音乐|曲子|一下|一首)\\s*/u, '')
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
  const reminder = useRef(null)
  const previousTurn = useRef(null)
  const archiveContext = useRef({})
  const sequence = useRef(0)
  const [revision, setRevision] = useState(0)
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
      setArchived(plans.length || stories.length ? {plans: plans.length, stories: stories.length} : null)
      for (const plan of plans) feed('PLAN', {...plan, id: ++sequence.current, created_at: timestamp()})
      for (const story of stories) feed('PRIVATE_STORY', {...story, id: ++sequence.current, created_at: timestamp()})
      const controller = new AbortController()
      request.current = controller
      void ask(packet.text, controller)
      return true
    }
    const {action, payload = {}} = packet
    if (action === 'DND') current.current.onElder({type: 'SETTINGS', dnd: payload.enabled})
    if (['MENU', 'CATALOG', 'PLAY', 'MEDIA_NEXT', 'SHOW_REMINDER'].includes(action)) {
      request.current?.abort()
      request.current = null
    }
    if (action === 'MENU') show(greeting)
    if (action === 'CATALOG') {
      show('想听哪一段？', 'CATALOG', {category: payload.category,
        items: programs.filter(item => item.category === payload.category)})
    }
    if (action === 'PLAY' || action === 'MEDIA_NEXT') play(payload.category, payload.id, payload.after)
    if (action === 'SHOW_REMINDER' && reminder.current) {
      show('请按您自己的用药安排核对。', 'REMINDER', {title: '演示用药提醒', reminder_id: reminder.current.id})
    }
    if (action === 'CONFIRM_REMINDER' && reminder.current?.id === payload.reminder_id) {
      feed('REMINDER', {...reminder.current, status: 'CONFIRMED'})
      reminder.current = null
      show('好的，已记下您的确认。')
    }
    return true
  }

  function command(route) {
    if (route === 'reset') {
      request.current?.abort()
      request.current = null
      reminder.current = event.current = null
      previousTurn.current = null
      archiveContext.current = {}
      setArchived(null)
      current.current.onChild({type: 'SNAPSHOT', life_stories: [], private_stories: [], plans: [], memories: [], reminders: [], events: []})
      current.current.onElder({type: 'SETTINGS', dnd: false})
      setRevision(value => value + 1)
      show(greeting)
    }
    if (route === 'trigger_proactive') show('王阿姨，喝口水休息一下吧。想听什么节目？')
    if (route === 'trigger_reminder') {
      reminder.current = {id: ++sequence.current, status: 'PENDING', created_at: timestamp()}
      feed('REMINDER', reminder.current)
      sendElder({action: 'SHOW_REMINDER'})
    }
    if (route === 'share_story') {
      const story = {id: ++sequence.current, created_at: timestamp(), title: '第一次学做桂花糕',
        summary: '年轻时，王奶奶和邻居一起蒸桂花糕。出锅时整条巷子都是桂花香。',
        source_quote: '她告诉我要等蒸汽上来再放进去，我一辈子都记得。',
        chat_prompt: '您还记得那位教您做桂花糕的邻居吗？'}
      feed('LIFE_STORY', story)
      show('示例故事已分享，可以到家人手记里看看。')
    }
  }

  return {elder: {online: true, send: sendElder}, child: {online: true, send: sendChild}, command, revision, archived}
}
