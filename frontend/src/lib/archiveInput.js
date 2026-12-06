const number = '[零〇一二三四五六七八九十两百\\d]+'
const week = '(?:周|星期|礼拜)'
const namedDay = String.raw`大后天|明(?:天|日|早|晚|儿(?:个)?)|后天|今(?:天|晚|早|儿(?:个)?)|(?:下下|大下|下(?:个)?|这(?:个)?|本|每(?:个)?)?${week}[一二三四五六日天末]|下(?:个)?(?:周|星期|礼拜)(?![一二三四五六日天末])|(?:下|这|本)(?:个)?月(?:${number}[日号])?`
const date = String.raw`(?:(?:\d{4}|今|明|后)年)?${number}月${number}[日号]|${number}号|(?:\d{4}|今|明|后)年(?:春节|中秋|国庆|元旦)?`
const relative = String.raw`(?:再)?过(?:半|${number})(?:个)?(?:天|${week}|月|小时|分钟)|(?:半|${number})(?:个)?(?:天|${week}|月|小时|分钟)(?:以?后|之后)`
const period = '凌晨|清早|一大早|一早|早上|上午|中午|午后|下午|傍晚|晚上'
const clock = String.raw`\d{1,2}[:：]\d{2}|(?:${number}[点時时])(?:半|一刻|三刻|${number}分)?`
const dayTime = new RegExp(String.raw`(?:${relative}|${namedDay}|${date})(?:[\s，,]*(?:${period}))?(?:[\s，,]*(?:${clock}))?(?:左右|前后|以前|之前|前)?`, 'u')
const timeOnly = new RegExp(String.raw`(?:${period})(?:\s*(?:${clock}))?|${clock}`, 'u')
const pastCue = new RegExp(String.raw`小时[候侯]|从小|孩提|童年|(?:上学|念书|读书|学生)那会儿|刚毕业|年轻(?:时(?:候)?|的时[候侯]|那会儿|那阵子|那几年)?|(?:^|[，,])我?${number}岁(?!的|生日)(?:那年|的时候)?|当年|那年|那时候|那会儿|早些年|(?:念书|读书|上学)时|退休前|以前|曾经|\d{4}年|${number}多?年前|上世纪|[五六七八九]十年代`, 'u')
const memoryCue = /我还记得|我记得|我想起|让我想起|回想起来|有一回|有一次|第一次|记得那/u
const personal = /(?:^|[，,])(?:我|我们|咱们)|我家|我的|我在|我和|我跟|我就|我从|带我|陪我|跟我|父亲|母亲|爸妈|奶奶|爷爷|外婆|外公|老伴/u
const lived = /住|出生|孤身|离开|离家|搬|进厂|参军|入伍|下乡|结婚|成家|工作|上班|打工|进城|闯荡|学徒|读书|教书|考上|毕业|种地|放牛|放羊|修过|开始|学会|做过|当过|去过|见过|遇见|认识|小时[候侯]|第一次|带着|背着|背了|骑着|扛着|跟着|跟随|有一次|常常|经常|每次|总爱|总是|天天/u
const directive = /提醒我|给我个提醒|帮我(?:记|存|留)|记得提醒|麻烦.{0,5}记|别忘了/u
const intention = /打算|准备|计划|约(?:好|了)|预约|定(?:在|好了)|(?:我|我们|咱们)(?:想|要|得|会|还得)|还得|得去|要去|把(?=.{2})|我跟.{1,12}约/u
const action = /去[\p{Script=Han}]{1,16}|见(?:面|老朋友|老友|朋友|同事)|聚(?:餐|一聚)|培训|开会|轮班|值班|上班|面试|出差|复查|复诊|体检|看(?:病|诊|医生|牙|电影)|买|接|取|拿|领|交|缴|送|办事|上课|检查|打电话|坐车|出发|赴约|吃(?:药|饭)|散步|问候|做客|拜访|探望|过生日|开车|开学|参加|讲座|回(?:家|老家)|做饭|换窗帘|刷漆|办证|清理|擦窗|下棋|喝茶|还书|拍照|打扫|洗衣|看展/u
const speculative = /如果|假设|假如|比如说|举个例子|要是.{0,10}的话/u
const programRequest = /^(?:(?:我)?(?:想|要)听|听歌|听音乐|点播|(?:请|帮我|给我)?(?:播放|放一首|来一首))/u
const question = /[？?]\s*$|吗[。！!]?\s*$|为什么|怎么做|怎么办|要不要|有没有|能不能|什么时候|几点钟?[去做见]?好/u
const conversationalTag = /[,，]\s*(?:你说呢|你想听吗|有意思吧|好不好|对吧|是不是|对不对|你说是不是)[？?。！!]?\s*$/u
const previousEvent = /大前天|前天|昨天|昨(?:天|晚|早)|上(?:个)?(?:周|星期|礼拜|月)|去年|前年|刚才|已经(?:完成|去过|做完|办完|见过|回来了)/u
const cancelled = /取消|改天再说|不去了|不用去了|(?:先|暂时)不(?:去|做|办)/u
const introduction = /^(?:我|咱们)?(?:想|来|给你|跟你|想给你|想跟你)?(?:讲讲?|说说?|聊聊?|分享|回忆)(?:一下|下)?(?:(?:我(?:自己)?的?|关于我)?(?:年轻(?:时|的时候|那会儿)?|小时候|童年|以前|当年|人生中|一段|一件|一点|一些))?(?:我的|的)?(?:一段|一件|一点|一些)?(?:经历|回忆|往事|故事|事情|事儿|事)?[吧啊呢～\s]*$/u
const punctuation = /[\s\p{P}]/gu
const stripAddress = text => text.replace(/^(?:刘)?看山[，,：:\s]*/u, '').trim()
const shortTitle = text => text.length > 26 ? text.slice(0, 26) + '…' : text
const textOnly = text => text.replace(punctuation, '')

function validWhen(when, now) {
  const exact = /^(?:(\d{4}|今|明|后)年)?(\d{1,2})月(\d{1,2})[日号]/u.exec(when)
  if (!exact) {
    const year = /^(\d{4})年/u.exec(when)
    return !year || Number(year[1]) >= now.getFullYear()
  }
  const [, givenYear, month, date] = exact
  const offset = {今: 0, 明: 1, 后: 2}[givenYear]
  const year = offset !== undefined ? now.getFullYear() + offset : Number(givenYear || now.getFullYear())
  const target = new Date(year, Number(month) - 1, Number(date))
  return target.getMonth() === Number(month) - 1 && target.getDate() === Number(date)
    && target >= new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

const hasActivity = text => {
  const residue = textOnly(text).replace(/^(?:请|麻烦)?(?:提醒我|帮我(?:记一下|记住|记下)?|我(?:想|得|要|准备|打算|会))?/u, '')
  return residue.length >= 2 && (action.test(residue) || intention.test(text) || directive.test(text))
}

function readPlan(text, now) {
  const onlyClock = text.match(timeOnly)?.[0]
  const time = text.match(dayTime)?.[0]
    || (onlyClock && (intention.test(text) || directive.test(text) || /[点时時:：]/u.test(onlyClock)) ? onlyClock : '')
  if (!time || !validWhen(time, now) || cancelled.test(text)) return null
  const activity = text.replace(time, '')
  if (pastCue.test(activity) || previousEvent.test(activity) || !hasActivity(activity)) return null
  const title = stripAddress(text).replace(/^(?:请|麻烦)?(?:提醒我|帮我(?:记一下|记住|记下))[,，：:\s]*/u, '').trim()
  return {title, when: time.replace(/[,，]+\s*/gu, '')}
}

function justTime(text, dateMatch) {
  if (!dateMatch) return false
  const detail = textOnly(text.replace(dateMatch, '')).replace(/^(?:就定在|定在|那就|就|等到|等|是|时间是)?(?:吧|呢|啊)?$/u, '')
  return !detail
}

function storyOpening(text) {
  return introduction.test(text) || (pastCue.test(text) && textOnly(text.replace(pastCue, '')).length < 3)
}

function startsStory(text, lead) {
  const length = textOnly(text).length
  if (length < 4 || storyOpening(text) || programRequest.test(text)) return false
  return (pastCue.test(text) || memoryCue.test(text)) && (personal.test(text) || lived.test(text))
    || Boolean(lead) && (length >= 6 || personal.test(text) || lived.test(text))
    || personal.test(text) && /当过|去过|做过|住过|学过|入伍|下乡|我毕业|我结婚|我出生/u.test(text)
}

function continuesStory(text) {
  return /^(?:后来|当时|接着|于是|再后来|那|当年|之后|每天|每次|我们|我|她|他|家里|大家|幸好|没想到|就这样)/u.test(text)
    || personal.test(text) || lived.test(text)
}

function splitTopics(text, now) {
  const chunks = []
  let current = ''
  for (const clause of text.match(/[^，,]+[，,]*/gu) || []) {
    const markedPlan = readPlan(clause.trim(), now)
    if (current && (markedPlan && (pastCue.test(current) || memoryCue.test(current) || readPlan(current, now))
      || (pastCue.test(clause) || memoryCue.test(clause)) && readPlan(current, now))) {
      chunks.push(current.replace(/[，,]+$/u, '').trim())
      current = ''
    }
    current += clause
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks
}

export function archiveInput(text, now = new Date(), context = {}) {
  const plans = []
  const stories = []
  let storyLead = context.story || ''
  let timeLead = context.time || ''
  let activityLead = context.activity || ''
  let activeStory = null
  const sentences = text.match(/[^。！？!?；;\n]+[。！？!?；;]?/gu) || []
  for (const raw of sentences) {
    const statement = raw.trim().replace(conversationalTag, '')
    if (speculative.test(statement) || question.test(statement) && !directive.test(statement)) {
      activeStory = null
      storyLead = timeLead = activityLead = ''
      continue
    }
    for (const part of splitTopics(statement.replace(/[。！？!?；;]\s*$/u, ''), now)) {
      const content = stripAddress(part)
      if (!content) continue
      const ownDay = content.match(dayTime)?.[0]
      const ownTime = ownDay || content.match(timeOnly)?.[0]
      const timeFragment = justTime(content, ownTime) && validWhen(ownTime, now)
      const joined = timeFragment && activityLead ? `${activityLead}，${content}`
        : timeLead && !ownDay && !pastCue.test(content) ? `${timeLead}，${content}` : content
      const plan = readPlan(joined, now)
      if (plan) {
        plans.push(plan)
        activeStory = null
        storyLead = timeLead = activityLead = ''
        continue
      }
      timeLead = timeFragment ? (!ownDay && timeLead ? `${timeLead}，${ownTime}` : ownTime) : ''
      activityLead = !timeLead && !ownTime && !storyLead && !activeStory && !memoryCue.test(content)
        && !cancelled.test(content) && !pastCue.test(content) && !previousEvent.test(content)
        && (intention.test(content) || directive.test(content)) && hasActivity(content) ? content : ''
      if (timeLead || activityLead) {
        activeStory = null
        storyLead = ''
        continue
      }
      if (activeStory && !ownTime && continuesStory(content)) {
        activeStory.summary += `。${content}`
        activeStory.source_quote = activeStory.summary
      } else if (startsStory(content, storyLead)) {
        const summary = storyLead ? `${storyLead}。${content}` : content
        activeStory = {title: shortTitle(content), summary, source_quote: summary}
        stories.push(activeStory)
      } else {
        activeStory = null
      }
      storyLead = !activeStory && storyOpening(content) ? content : ''
    }
  }
  return {plans, stories, context: {story: storyLead, time: timeLead, activity: activityLead}}
}
