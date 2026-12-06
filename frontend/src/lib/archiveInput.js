const number = '[零〇一二三四五六七八九十两百\\d]+'
const day = String.raw`大后天|明(?:天|早|晚|儿)|后天|今(?:天|晚|早)|大下周|下下周|(?:下(?:个)?|这(?:个)?|本|每(?:个)?)?(?:周|星期|礼拜)[一二三四五六日天]|(?:下|这|本)个月(?:${number}[日号])?|明年|(?:${number}年)?${number}月${number}[日号]|(?:这个月|本月)?${number}号|过${number}天|再过${number}天|${number}天后|下周末|(?:这|本)周末|周末`
const period = '凌晨|清早|一早|早上|上午|中午|午后|下午|傍晚|晚上'
const clock = String.raw`\d{1,2}[:：]\d{2}|(?:${number}[点時时])(?:半|一刻|三刻|${number}分)?`
const dayTime = new RegExp(String.raw`(?:\d{4}年\d{1,2}月\d{1,2}[日号]|${day})(?:[\s，,]*(?:${period}))?(?:[\s，,]*(?:${clock}))?`, 'u')
const timeOnly = new RegExp(String.raw`(?:${period})(?:\s*(?:${clock}))?|${clock}`, 'u')
const planCue = /提醒|帮我记|记下|记住|安排|打算|准备|计划|约好|约了|预约|我(?:想|要|得|会)|别忘了|得去|还得|要去/i
const task = /去[\p{Script=Han}]{1,20}|开会|见面|见老朋友|见朋友|见同事|聚餐|复查|复诊|看诊|看牙|体检|买|接|取|拿|领|交|缴|送|上课|办事|检查|打电话|坐车|出发|赴约|吃药|吃饭|散步|问候|做客|拜访|探望|过生日|开车|开学|参加|回家|回老家|看电影|做饭|聚一聚|讲座|值班|上班|面试|出差/u
const pastCue = /小时候|小时侯|从小|孩提|童年|上学那会儿|念书那会儿|刚毕业|年轻(?:时|的时候|那会儿|那阵子|那几年|的时候的)?|我.{0,4}岁那年|当年|那年|那时候|那会儿|早些年|念书时|读书时|上学时|退休前|以前|曾经|\d{4}年|[一二三四五六七八九十\d]+多?年前|上世纪|[七八九]十年代/u
const lived = /长大|长在|住在|出生|搬到|搬家|认识|遇到|认识了|结婚|成家|带着|带我|陪我|学会|学过|当过|做过|参加过|种地|下地|放牛|放羊|种菜|在.{1,25}(?:上班|读书|工作|教书|学徒|打工|干活)|工作了|干了.{1,8}年|第一次|还记得|有一回|有一次|我记得|记得那|亲身经历|骑着|背着|扛着|跟着|常常|经常|最喜欢|天天|每天都|总是/u
const personal = /^(?:我|我们|咱们)|我在|家里|我家|我和|我跟|我的|我就|我从|我爸|我妈|父亲|母亲|奶奶|爷爷|老伴|带我|陪我|跟我/u
const question = /[？?]\s*$|吗[。！!]?\s*$|如果|假设|假如|比如说|举个例子|为什么|怎么做|怎么办|要不要|有没有|能不能|什么时候|几点钟?[去做见]?好/u
const rejectPlan = /取消|改天再说|不去了|不用去了|已经(?:完成|去过|做完|办完)|昨天|前天|去年|刚才/u
const leadOnly = /^(?:看山[，,：:\s]*)?(?:我想|我来|我给你|给你|跟你)?(?:讲讲?|说说?|聊聊?|分享)?(?:下|一下)?(?:我(?:自己)?(?:的)?)?(?:年轻.{0,5}|小时候.{0,4}|以前.{0,4}|人生.{0,4}|一段|一件|一回|那时候)?(?:经历|回忆|往事|故事|事情|事儿|事)?[吧啊呢，,：:\s]*$/u
const stripAddress = text => text.replace(/^看山[，,：:\s]*/, '').trim()
const excerpt = text => text.length > 26 ? text.slice(0, 26) + '…' : text
const noSubject = /[\s，,、。:：!！]/gu

function validDay(when, now) {
  const date = when.match(/^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]/)
  if (!date) return true
  const target = new Date(Number(date[1] || now.getFullYear()), Number(date[2]) - 1, Number(date[3]))
  return target.getMonth() === Number(date[2]) - 1 && target.getDate() === Number(date[3])
    && target >= new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function readPlan(text, now) {
  const when = text.match(dayTime)?.[0] || (planCue.test(text) ? text.match(timeOnly)?.[0] : '')
  if (!when || !validDay(when, now) || rejectPlan.test(text)) return null
  const title = stripAddress(text).replace(/^(?:请)?(?:到时候)?(?:提醒我|帮我记(?:一下|住)?)[，,：:\s]*/, '').trim()
  const activity = title.replace(when, '').replace(noSubject, '')
  if (activity.length < 2 || (!task.test(activity) && !planCue.test(title))) return null
  return {title, when}
}

function readStory(text, context) {
  const original = stripAddress(text)
  const storyLead = original.match(pastCue)?.[0] || ''
  const details = original.replace(pastCue, '').replace(noSubject, '')
  const fromExperience = lived.test(original) && personal.test(original)
    && !(!storyLead && /常常|经常|最喜欢|天天|每天都|总是/.test(original))
  const fromNarrative = Boolean(context || storyLead) && details.length >= 7
    && (personal.test(original) || lived.test(original) || Boolean(context))
  if ((!fromExperience && !fromNarrative) || leadOnly.test(original) || details.length < 4) return null
  return {title: excerpt(original), source_quote: context ? context + '。' + original : original}
}

export function archiveInput(text, now = new Date(), context = {}) {
  const plans = []
  const stories = []
  const parts = text.match(/[^。！？!?；;\n]+[。！？!?；;]?/gu) || []
  let storyLead = context.story || ''
  let timeLead = context.time || ''
  for (const raw of parts) {
    const sentence = raw.trim()
    if (!sentence || question.test(sentence)) {
      storyLead = ''
      timeLead = ''
      continue
    }
    const content = sentence.replace(/[。！？!?；;]$/u, '').trim()
    const possibleTime = content.match(dayTime)?.[0]
    const explicitPast = pastCue.test(content) && !possibleTime
    const joinedPlan = timeLead && !possibleTime && !explicitPast ? timeLead + '，' + content : content
    const plan = readPlan(joinedPlan, now)
    if (plan) {
      plans.push(plan)
      timeLead = ''
      storyLead = ''
      continue
    }
    if (possibleTime && validDay(possibleTime, now)
      && stripAddress(content).replace(possibleTime, '').replace(noSubject, '').length <= 3) {
      timeLead = possibleTime
      storyLead = ''
      continue
    }
    const story = readStory(content, storyLead)
    if (story) {
      stories.push(story)
      storyLead = ''
      timeLead = ''
    } else if (pastCue.test(content) && (leadOnly.test(stripAddress(content)) || content.length <= 12)) {
      storyLead = content
      timeLead = ''
    } else {
      storyLead = ''
      timeLead = ''
    }
  }
  return {plans, stories, context: {story: storyLead, time: timeLead}}
}
