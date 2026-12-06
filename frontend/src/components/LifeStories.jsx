import React, {useEffect, useRef, useState} from 'react'
import {readingStories} from '../lib/readingStories'
import useCloudVoice from '../hooks/useCloudVoice'
import './life-stories.css'

const storageKey = 'kanshan.personalStories'
const maxStoryLength = 6000

function readSavedStories() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(entries) ? entries.filter(entry => typeof entry?.id === 'string' && typeof entry.title === 'string' && typeof entry.summary === 'string') : []
  } catch { return [] }
}

function StoryRecorder({question, draft, setDraft, onSave}) {
  const {title, text} = draft
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const input = useRef(null)
  const voice = useCloudVoice(true, transcript => {
    setDraft(previous => ({...previous, text:[previous.text.trimEnd(), transcript].filter(Boolean).join('\n').slice(0, maxStoryLength)}))
    setNotice('这段话已经写进正文，可以修改或继续说。')
  }, () => {}, message => setNotice(message))

  function save(event) {
    event.preventDefault()
    const summary = text.trim()
    if (!summary || voice.listening) return
    const firstLine = summary.split(/[\n。！？]/u)[0]
    const story = {id: crypto.randomUUID(), title: title.trim() || firstLine.slice(0, 24) || '我的一段回忆',
      summary, created_at: new Date().toISOString()}
    if (!onSave(story)) setSaveError('浏览器暂时无法保存。正文还在，可以复制下来。')
  }

  const recordingLabel = {starting:'正在打开麦克风…', listening:'说完了，识别这段', finishing:'正在识别…'}[voice.phase] || '点一下，讲故事'
  return <form className="story-recorder" onSubmit={save}>
    <div className="story-prompt"><strong>从这里说起</strong><p>{question || '先想一件小事。那是哪一年、在哪里，当时身边有谁？'}</p></div>
    <div className="story-record-actions">
      <button type="button" className="story-primary" disabled={!voice.available || (!voice.listening && text.length >= maxStoryLength) || ['starting', 'finishing'].includes(voice.phase)}
        onClick={() => { setNotice(''); voice.start() }}>{recordingLabel}</button>
      {voice.listening ? <button type="button" onClick={() => { voice.stop(false); setNotice('已取消这一段录音。') }}>取消录音</button>
        : <button type="button" onClick={() => input.current?.focus()}>我想写下来</button>}
    </div>
    <p className="story-note" role="status">{notice || (voice.available ? '每次最多说 18 秒。录音通过在线语音识别转成文字。' : '暂无可用的在线识别。您可以先写下来。')}</p>
    <label>故事标题（可选）<input value={title} onChange={event => { const title = event.target.value; setDraft(previous => ({...previous, title})) }} maxLength={50} placeholder="给这段回忆起个名字"/></label>
    <label>我的故事<textarea ref={input} value={text} onChange={event => { const text = event.target.value; setDraft(previous => ({...previous, text})) }} maxLength={maxStoryLength} rows={6} placeholder="那天发生了什么？从您记得最清楚的地方写起。"/></label>
    {saveError && <p className="story-error" role="alert">{saveError}</p>}
    <div className="story-record-actions">
      <button className="story-primary" disabled={!text.trim() || voice.listening}>保存我的故事</button>
      <small>识别后可以先修改。保存的故事仅留在当前浏览器。</small>
    </div>
  </form>
}

export default function LifeStories({archived, initialStory = null}) {
  const [tab, setTab] = useState(initialStory ? 'saved' : 'read')
  const [reading, setReading] = useState(null)
  const [starter, setStarter] = useState('')
  const [draft, setDraft] = useState({title:'', text:''})
  const [saved, setSaved] = useState(readSavedStories)
  const [selected, setSelected] = useState(initialStory)
  const [savedNotice, setSavedNotice] = useState('')
  const heading = useRef(null)
  const personal = [...saved, ...archived]
  const selectedStory = personal.find(story => story.id === selected) || personal[0]

  useEffect(() => {
    if (initialStory) heading.current?.focus()
  }, [initialStory])

  function show(next) {
    setTab(next)
    setSavedNotice('')
    requestAnimationFrame(() => heading.current?.focus())
  }

  function save(story) {
    const next = [story, ...saved]
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { return false }
    setSaved(next)
    setDraft({title:'', text:''})
    setSelected(story.id)
    show('saved')
    setSavedNotice('故事已保存到当前浏览器。')
    return true
  }

  function tell(question = '') {
    setStarter(question)
    show('tell')
  }

  return <div className="life-stories">
    <nav className="story-nav" aria-label="人生故事栏目">
      <button aria-current={tab === 'read' ? 'page' : undefined} onClick={() => { setReading(null); show('read') }}>读短篇</button>
      <button aria-current={tab === 'tell' ? 'page' : undefined} onClick={() => tell()}>讲我的故事</button>
      <button aria-current={tab === 'saved' ? 'page' : undefined} onClick={() => show('saved')}>我的故事{personal.length ? ` · ${personal.length}` : ''}</button>
    </nav>
    {tab === 'read' && (reading ? <div className="story-reader">
      <button className="story-back" onClick={() => { setReading(null); show('read') }}>← 返回短篇</button>
      <h2 ref={heading} tabIndex={-1}>{reading.title}</h2>
      <img className="story-reader-cover" src={reading.cover} alt={reading.alt} width="960" height="640"/>
      <div className="story-prose">{reading.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
      <div className="story-prompt"><strong>您有没有这样的回忆？</strong><p>{reading.question}</p><button className="story-primary" onClick={() => tell(reading.question)}>我也来讲一讲</button></div>
    </div> : <>
      <h2 ref={heading} tabIndex={-1}>读一段，想一想</h2>
      <div className="story-books">{readingStories.map(story => <section className="story-book" key={story.id}>
        <img src={story.cover} alt={story.alt} width="960" height="640"/>
        <div><small>{story.topic}</small><h3>{story.title}</h3><p>{story.excerpt}</p>
          <button className="story-primary" onClick={() => { setReading(story); show('read') }}>阅读《{story.title}》</button>
        </div>
      </section>)}</div>
    </>)}
    {tab === 'tell' && <><h2 ref={heading} tabIndex={-1}>把这段回忆留下来</h2><StoryRecorder question={starter} draft={draft} setDraft={setDraft} onSave={save}/></>}
    {tab === 'saved' && <>
      <h2 ref={heading} tabIndex={-1}>我的故事</h2>
      {savedNotice && <p className="story-note" role="status">{savedNotice}</p>}
      {selectedStory ? <div className="story-layout">
        <nav aria-label="故事章节">{personal.map(story => <button key={story.id} aria-pressed={story.id === selectedStory.id} onClick={() => setSelected(story.id)}>{story.title}</button>)}</nav>
        <article><h3>{selectedStory.title}</h3>{selectedStory.source_quote && selectedStory.summary && selectedStory.source_quote !== selectedStory.summary
          && <blockquote>我的原话<p>“{selectedStory.source_quote}”</p></blockquote>}
          <p>{selectedStory.summary || selectedStory.source_quote}</p></article>
      </div> : <p>您保存的回忆会收在这里。</p>}
      <button className="story-primary story-write-another" onClick={() => tell()}>再记一段故事</button>
    </>}
  </div>
}
