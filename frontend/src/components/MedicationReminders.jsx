import React, {useEffect, useState} from 'react'
import Icon from './Icon'
import {speakWithSystem} from '../speech'
import './medication-reminders.css'

const storageKey = 'kanshan.medication-reminders.v1'
const presets = ['高血压', '糖尿病', '血脂异常', '骨质疏松', '自定义']

function loadReminders() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function localDay(date = new Date()) {
  const twoDigits = number => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`
}

function atTime(day, time) {
  return new Date(day + 'T' + time)
}

function dueOccurrence(reminder, now) {
  const day = reminder.repeat === 'daily' ? localDay(now) : reminder.start
  return day >= reminder.start && reminder.checked !== day && atTime(day, reminder.time) <= now
    ? day : null
}

function scheduleLabel(reminder) {
  return reminder.repeat === 'daily' ? `每天 ${reminder.time}` : `${reminder.start} ${reminder.time}`
}

function description(reminder) {
  return [reminder.name, reminder.dose].filter(Boolean).join('，')
}

function blankForm(category = '自定义') {
  return {category, name:'', dose:'', repeat:'daily', time:'', start:localDay()}
}

export default function MedicationReminders({expanded, sound, dnd}) {
  const [reminders, setReminders] = useState(loadReminders)
  const [now, setNow] = useState(() => new Date())
  const [draft, setDraft] = useState(null)
  const [notice, setNotice] = useState('')
  const [storageWarning, setStorageWarning] = useState(false)

  useEffect(() => {
    const refresh = () => setNow(new Date())
    function sync(event) {
      if (event.key === storageKey || event.key === null) setReminders(loadReminders())
    }
    const timer = window.setInterval(refresh, 5000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', sync)
    }
  }, [])

  function update(change, message) {
    const next = change(storageWarning ? reminders : loadReminders())
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageWarning(false)
    } catch {
      setStorageWarning(true)
    }
    setReminders(next)
    setNow(new Date())
    setNotice(message)
  }

  function openForm(record) {
    setDraft(record)
    setNotice('')
  }

  function setField(field, value) {
    setDraft(previous => ({...previous, [field]: value}))
  }

  function save(event) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) {
      setNotice('请填写药名或提醒名称。')
      return
    }
    const currentTime = new Date()
    const today = localDay(currentTime)
    let start = draft.repeat === 'daily' ? today : draft.start
    if (atTime(start, draft.time) <= currentTime) {
      if (draft.repeat === 'once') {
        setNotice('请选择还没到的日期和时间。')
        return
      }
      const tomorrow = new Date(currentTime)
      tomorrow.setDate(tomorrow.getDate() + 1)
      start = localDay(tomorrow)
    }
    const record = {...draft, name, dose: draft.dose.trim(), start,
      id: draft.id || crypto.randomUUID(), checked: null}
    update(rows => [...rows.filter(row => row.id !== record.id), record],
      draft.repeat === 'daily' && start !== today ? `提醒已设置，从明天 ${record.time} 开始。` : '提醒已设置。')
    setDraft(null)
  }

  const due = reminders.flatMap(reminder => {
    const occurrence = dueOccurrence(reminder, now)
    return occurrence ? [{reminder, occurrence}] : []
  }).sort((a,b) => scheduleLabel(a.reminder).localeCompare(scheduleLabel(b.reminder)))

  return <>
    {due.length > 0 && <section className="toolbar medication-panel" aria-labelledby="medication-due-heading">
      <h2 id="medication-due-heading"><Icon name="bell" size={22}/> 到点提醒</h2>
      <p className="medication-note" role="status">有 {due.length} 项用药安排到了设定时间，请按自己的医嘱核对。</p>
      <ul className="medication-list">{due.map(({reminder, occurrence}) => <li key={reminder.id}>
        <div><strong>{description(reminder)}</strong><small>{scheduleLabel(reminder)}</small></div>
        <div className="medication-actions">
          {sound && !dnd && <button type="button" onClick={() => speakWithSystem('您有一项用药提醒，请查看屏幕。')}>听提醒</button>}
          <button type="button" onClick={() => update(rows => rows.map(row => row.id === reminder.id ? {...row, checked: occurrence} : row), '已标记为核对。')}>我已核对</button>
        </div>
      </li>)}</ul>
    </section>}
    <section className="toolbar medication-panel" id="medication-settings" aria-labelledby="medication-heading" hidden={!expanded}>
      <h2 id="medication-heading">用药提醒</h2>
      <p className="medication-note">先选分类，再按医嘱填写药名、剂量和提醒时间。提醒只保存在当前浏览器，需要保持页面打开。</p>
      <div className="medication-presets" aria-label="用药提醒分类">
        {presets.map(category => <button type="button" key={category} aria-pressed={draft?.category === category}
          onClick={() => openForm(blankForm(category))}>{category}</button>)}
      </div>
      {draft && <form className="medication-form" onSubmit={save}>
        <h3>{draft.id ? '修改' : '新建'}{draft.category === '自定义' ? '自定义' : '“' + draft.category + '”'}提醒</h3>
        <div className="medication-fields">
          <label>药名或提醒名称<input required maxLength={60} value={draft.name} onChange={event => setField('name', event.target.value)}/></label>
          <label>剂量（选填）<input maxLength={40} value={draft.dose} onChange={event => setField('dose', event.target.value)}/></label>
          <label>提醒频率<select value={draft.repeat} onChange={event => setField('repeat', event.target.value)}>
            <option value="daily">每天</option><option value="once">仅一次</option>
          </select></label>
          <label>提醒时间<input required type="time" value={draft.time} onChange={event => setField('time', event.target.value)}/></label>
          {draft.repeat === 'once' && <label>提醒日期<input required type="date" min={localDay(now)} value={draft.start} onChange={event => setField('start', event.target.value)}/></label>}
        </div>
        <div className="medication-actions">
          <button type="submit" className="medication-save">保存提醒</button>
          <button type="button" onClick={() => {setDraft(null);setNotice('')}}>取消</button>
        </div>
      </form>}
      {notice && <p role="status" className="medication-note">{notice}</p>}
      {storageWarning && <p role="alert" className="medication-note">浏览器无法保存数据，关闭或刷新页面后提醒可能丢失。</p>}
      <h3>我的提醒</h3>
      {reminders.length === 0 ? <p className="medication-note">还没有提醒。选上面的分类就可以添加。</p>
        : <ul className="medication-list">{reminders.map(reminder => <li key={reminder.id}>
          <div><strong>{description(reminder)}</strong>
            <small>{reminder.category} · {scheduleLabel(reminder)}{reminder.repeat === 'once' && reminder.checked ? ' · 已核对' : ''}</small></div>
          <div className="medication-actions">
            <button type="button" aria-label={`编辑 ${reminder.name}`} onClick={() => openForm(reminder)}>编辑</button>
            <button type="button" aria-label={`删除 ${reminder.name}`} onClick={() => {
              if (draft?.id === reminder.id) setDraft(null)
              update(rows => rows.filter(row => row.id !== reminder.id), '已删除提醒。')
            }}>删除</button>
          </div>
        </li>)}</ul>}
    </section>
  </>
}
