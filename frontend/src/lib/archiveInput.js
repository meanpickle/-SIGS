const future = /(?:大后天|后天|明天|明早|明晚|今晚|(?:下|这|本|每)(?:个)?(?:周|星期)[一二三四五六日天]?|(?:下|这|本)个月(?:[一二三四五六七八九十两\d]+[号日])?|明年|(?:\d{4}年)?\d{1,2}月\d{1,2}[日号])(?:[上下]午|早上|上午|中午|傍晚|晚上|凌晨)?(?:\s*(?:\d{1,2}[:：]\d{2}|[一二三四五六七八九十两\d]+点(?:半|[一二三四五六七八九十\d]+分)?))?/
const intent = /(?:提醒我|帮我记(?:一下|住)|我(?:想|要|得|会|准备|打算|计划|约了)|有个预约|去.{1,20}|开会|体检|复诊|复查|出发|见面|缴费|打电话|交(?:材料|作业)|取(?:报告|材料|药)|做(?:饭|检查)|接(?:孩子|孙子|孙女)|参加|拿药)/
const past = /小时候|童年|年轻时|年轻的时候|当年|那时候|读书时|上学时|退休前|以前|曾经|\d{4}年/
const personal = /我(?:们|家|和|爸|妈|爷爷|奶奶|父亲|母亲|老伴|在|去|还|就|跟|是|从|第一次)?/
const experience = /(?:在.{1,25}(?:工作|读书|上学|教书|当|住)|工作|读书|上学|毕业|结婚|搬|学会|学过|当过|做过|参加|经历|带(?:我|着)|陪(?:我|着)|一起|第一次)/
const speculative = /如果|假设|比如说|举个例子|能不能|可以吗|怎么办|要不要|有没有|几点|哪天|什么时候|谁会/

export function archiveInput(text, now = new Date()) {
  const plans = []
  const stories = []
  for (const raw of text.split(/[。！？!?；;\n]/)) {
    const sentence = raw.trim()
    if (!sentence || speculative.test(sentence)) continue
    const time = sentence.match(future)?.[0]
    const dated = time?.match(/^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]/)
    const target = dated ? new Date(Number(dated[1] || now.getFullYear()), Number(dated[2]) - 1, Number(dated[3])) : null
    const validDate = !dated || (target.getMonth() === Number(dated[2]) - 1
      && target.getDate() === Number(dated[3])
      && target >= new Date(now.getFullYear(), now.getMonth(), now.getDate()))
    if (time && validDate && intent.test(sentence) && !/(?:已经|刚刚|刚才|取消了|不用去了)/.test(sentence)) {
      const title = sentence.replace(/^(?:看山[，, ]*)?(?:请)?(?:提醒我|帮我记一下)[，,：:\s]*/, '').trim()
      if (title !== time) plans.push({title, when: time})
    } else if (sentence.length >= 8 && past.test(sentence) && personal.test(sentence) && experience.test(sentence)) {
      const short = sentence.replace(/^看山[，, ]*/, '')
      stories.push({title: short.length > 24 ? short.slice(0, 24) + '…' : short, source_quote: sentence})
    }
  }
  return {plans, stories}
}
