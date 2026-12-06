import assert from 'node:assert/strict'
import test from 'node:test'
import {archiveInput} from './archiveInput.js'

const today = new Date(2026, 11, 6, 9)
const recognize = (text, context) => archiveInput(text, today, context)

test('finds the time before or after a naturally phrased appointment', () => {
  for (const [text, when] of [
    ['三天以后我得给孙女学校交材料。', '三天以后'],
    ['我得去医院复查，时间定在周五下午两点半。', '周五下午两点半'],
    ['打算和老同事聚一聚，约的是明儿个傍晚。', '明儿个傍晚'],
    ['能不能提醒我，下周一给家里人打电话？', '下周一'],
    ['我明天给5岁的孙女过生日。', '明天'],
    ['后天见老朋友。', '后天'],
    ['明天。下午三点。去社区开会。', '明天下午三点'],
    ['我准备换窗帘。那就下周六早上吧。', '下周六早上'],
  ]) {
    const result = recognize(text)
    assert.deepEqual(result.plans.map(entry => entry.when), [when], text)
    assert.equal(result.stories.length, 0, text)
  }
})

test('pairs time and activity across turns in either order', () => {
  const time = recognize('下星期五下午。')
  assert.equal(time.plans.length, 0)
  assert.equal(recognize('把阳台栏杆重新刷一遍。', time.context).plans[0].when, '下星期五下午')
  const action = recognize('我打算和老同事聚一聚。')
  assert.equal(action.plans.length, 0)
  assert.match(recognize('那就周六中午吧。', action.context).plans[0].title, /老同事聚一聚/u)
})

test('archives a young adulthood memory with readable body and related sentences', () => {
  const text = '二十岁我背了个布包去广州闯荡。后来每天骑车上班。冬天车把上总是结霜。'
  const result = recognize(text)
  assert.equal(result.plans.length, 0)
  assert.equal(result.stories.length, 1)
  const [story] = result.stories
  assert.match(story.summary, /背了个布包去广州闯荡。后来每天骑车上班。冬天车把上总是结霜/u)
  assert.equal(story.source_quote, story.summary)
  const intro = recognize('我想给你讲讲我年轻的时候吧。')
  assert.equal(intro.stories.length, 0)
  assert.match(recognize('厂里每天都有晚班，窗户总开着。', intro.context).stories[0].summary, /晚上|晚班/u)
  assert.equal(recognize('我年轻时在小镇上的木工厂上班，有意思吧？').stories.length, 1)
})

test('a single chat can contain a memory and a separate future plan', () => {
  const result = recognize('我小时候常跟爷爷下地，下周四要去看他。')
  assert.equal(result.stories[0].summary, '我小时候常跟爷爷下地')
  assert.equal(result.plans[0].when, '下周四')
})

test('leaves questions, cancelled plans, past appointments and music requests in chat', () => {
  for (const text of ['明天要下雨。', '下周五去哪里体检比较好？', '昨天在家里吃饭。',
    '2025年12月25日去看老同学。', '明天不去了。', '假如周一放假我就去钓鱼。', '我想听年轻时的歌曲']) {
    const result = recognize(text)
    assert.deepEqual(result.plans, [], text)
    assert.deepEqual(result.stories, [], text)
  }
})
