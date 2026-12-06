// Turn the flat render log into the two lists the archive page shows:
// a playback log, and conversations grouped by what was actually discussed.

// Cards that report an operation rather than a conversation.
const PLAYBACK = new Set(['MEDIA_PLAYER', 'CATALOG'])
const ROUTINE = new Set(['REMINDER', 'QUICK_MENU', 'SOS_ALERT'])

// Short acknowledgements carry no topic of their own.
const FILLER = /^(好的|嗯|知道了|没问题|我听到了|继续为您播放|已请求暂停|给您把音量|您说的这段往事|这次聊天内容不记)/

// The reminder answer is an acknowledgement, not a topic to browse.
const REMINDER_ECHO = /用药提醒到了|按自己的用药安排核对|已记下您的确认/

export function isPlayback(entry) {
  return PLAYBACK.has(entry.card)
}

export function isRoutine(entry) {
  return ROUTINE.has(entry.card)
}

// A reply belongs with the question before it, so pair them up first.
function pairs(history) {
  const out = []
  for (const entry of history) {
    if (entry.card === 'ASK') {
      out.push({ ask: entry, replies: [] })
    } else if (out.length) {
      out[out.length - 1].replies.push(entry)
    } else {
      out.push({ ask: null, replies: [entry] })
    }
  }
  return out
}

const TOPICS = [
  ['往事与家人', /当年|年轻|小时候|以前|那时候|老伴|儿子|女儿|孙|老友|老同学|厂|家里/],
  ['身体与作息', /睡|觉|累|腰|腿|疼|药|血压|吃饭|胃|锻炼|走路|身体/],
  ['做饭与吃食', /做饭|怎么做|蒸|炒|煮|菜|汤|面|饺子|鸡蛋|味道|好吃/],
  ['戏曲与音乐', /唱|戏|曲|歌|琴|评弹|京剧|越剧|听.*(song|曲)|乐/],
  ['读书与诗词', /诗|词|书|红楼|三国|西游|水浒|故事|小说|作者|写的/],
  ['谜语与游戏', /谜|猜|答案|提示|玩|游戏/],
  ['天气与出门', /天气|下雨|冷|热|风|出门|散步|买菜/],
  ['生活常识', /为什么|怎么回事|原理|是什么|能不能|可以吗|多久|多少/],
]

function topicOf(text) {
  for (const [name, pattern] of TOPICS) {
    if (pattern.test(text)) return name
  }
  return '随口聊聊'
}

// One title per thread, taken from what the elder actually said.
function titleOf(text) {
  const clean = text.replace(/^(看山|帮我|我想|请|能不能|可以)/, '').trim()
  const cut = clean.split(/[，。！？、；,.!?]/).find(part => part.trim().length > 1)
  const title = (cut || clean).trim()
  return title.length > 18 ? title.slice(0, 18) + '…' : title || '一段聊天'
}

export function playbackLog(history) {
  const log = []
  for (const entry of history) {
    if (entry.card !== 'MEDIA_PLAYER') continue
    const title = entry.item?.title || (entry.text.match(/《(.+?)》/) || [])[1] || '一段节目'
    const last = log[log.length - 1]
    // The same track pauses and resumes repeatedly; keep one row per track.
    if (last && last.title === title) {
      last.actions += 1
      last.at = entry.at
      continue
    }
    log.push({ id: entry.id, title, category: entry.item?.category || '', at: entry.at, actions: 1 })
  }
  return log.reverse()
}

export function routineLog(history) {
  return history
    .filter(isRoutine)
    .map(entry => ({
      id: entry.id,
      at: entry.at,
      kind: entry.card === 'REMINDER' ? '用药提醒' : entry.card === 'SOS_ALERT' ? '一键求助' : '节目菜单',
      text: entry.text,
    }))
    .reverse()
}

// "再说简单点" or "我只有两个鸡蛋呢" continues the previous question.
const FOLLOW_UP = /^(那|还有|再|又|也|但|可是|不过|换个|简单|详细|具体|为什么呢|怎么说)|^我(只|还|也|就)|说简单|举个例子|再解释|接着说|继续说/

function continues(previous, turn) {
  if (!previous || !turn.ask) return false
  const gap = new Date(turn.ask.at) - new Date(previous.at)
  // A follow-up arrives soon after, and stays on the same subject.
  if (!(gap >= 0 && gap < 10 * 60 * 1000)) return false
  if (FOLLOW_UP.test(turn.ask.text.trim())) return true
  return turn.ask.text.trim().length <= 10 && topicOf(turn.ask.text) === previous.topic
}

export function conversations(history) {
  const threads = []
  for (const turn of pairs(history)) {
    // Playback and routine turns are reported in their own lists.
    const spoken = turn.replies.filter(r => !isPlayback(r) && !isRoutine(r))
    if (!turn.ask && !spoken.length) continue
    if (!turn.ask) {
      const first = spoken[0]
      if (FILLER.test(first.text) || REMINDER_ECHO.test(first.text)) continue
      threads.push({
        id: spoken[0].id, topic: topicOf(spoken[0].text), title: titleOf(spoken[0].text),
        at: spoken[0].at, turns: spoken.map(r => ({ role: r.role, text: r.text, at: r.at })),
      })
      continue
    }
    if (turn.replies.length && !spoken.length) continue
    const messages = [{ role: turn.ask.role, text: turn.ask.text, at: turn.ask.at }]
      .concat(spoken.filter(r => !REMINDER_ECHO.test(r.text)).map(r => ({ role: r.role, text: r.text, at: r.at })))
    const previous = threads[threads.length - 1]
    if (continues(previous, turn)) {
      previous.turns = previous.turns.concat(messages)
      previous.at = turn.ask.at
      continue
    }
    threads.push({
      id: turn.ask.id, topic: topicOf(turn.ask.text), title: titleOf(turn.ask.text),
      at: turn.ask.at, turns: messages,
    })
  }
  return threads.reverse()
}

export function byTopic(threads) {
  const groups = new Map()
  for (const thread of threads) {
    if (!groups.has(thread.topic)) groups.set(thread.topic, [])
    groups.get(thread.topic).push(thread)
  }
  return [...groups.entries()]
    .map(([topic, items]) => ({ topic, items }))
    .sort((a, b) => b.items.length - a.items.length)
}

export function clockOf(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d) ? '' : d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
