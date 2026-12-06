import React, {useState} from 'react'
import Icon from './Icon'
import MedicationReminders from './MedicationReminders'

export default function DemoToolbar({dnd, act, sound, setSound, online, afternoonCare, navigation, onHome, isHome}) {
  const [open, setOpen] = useState(false)
  const [medicationOpen, setMedicationOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  async function showAfternoonCare() {
    setPending(true)
    setMessage('')
    try {
      if (afternoonCare) {
        if (!afternoonCare()) {
          setMessage('请先处理当前求助，再打开午后关怀。')
          return
        }
      } else {
        const response = await fetch('/api/demo/trigger_proactive', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:'{}',
        })
        if (!response.ok) throw new Error()
      }
      setMessage('午后关怀已显示在陪伴首页。')
    } catch {
      setMessage('暂时未能打开午后关怀，请稍后再试。')
    } finally {
      setPending(false)
    }
  }

  const brand = <><span><Icon name="fox" size={24}/></span>看山伴老</>
  return <>
    <header className="top">
      {onHome ? <button className="brand" onClick={onHome} aria-label="看山伴老，陪伴首页"
        aria-current={isHome ? 'page' : undefined}>{brand}</button> : <div className="brand">{brand}</div>}
      {navigation}
      <div className="top-right">
        <span className={'socket-state ' + (online ? 'online' : '')}><i/>{online ? (afternoonCare ? '双屏体验' : '本机双屏') : '正在连接'}</span>
        <button className="setting" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="elder-settings">
          <Icon name="sliders" size={16}/> 长辈设置 <Icon name="down" size={14}/>
        </button>
      </div>
    </header>
    {open && <div className="toolbar" id="elder-settings">
      <div className="toolbar-group">
        <button disabled={!online || pending} onClick={showAfternoonCare}>午后关怀</button>
        <button aria-controls="medication-settings" aria-expanded={medicationOpen}
          onClick={() => setMedicationOpen(!medicationOpen)}>用药提醒</button>
        <button aria-pressed={dnd} disabled={!online} onClick={() => act('DND', {enabled: !dnd})}>免打扰 · {dnd ? '开' : '关'}</button>
        <button aria-pressed={sound} onClick={() => setSound(!sound)}>语音朗读 · {sound ? '开' : '关'}</button>
        {!afternoonCare && <>
          <a href="/api/export/memories?scope=elder&format=md" download>个人文集 MD ↓</a>
          <a href="/api/export/memories?scope=elder&format=json" download>个人 JSON ↓</a>
        </>}
      </div>
      {message && <small role="status">{message}</small>}
    </div>}
    <MedicationReminders expanded={open && medicationOpen} sound={sound} dnd={dnd}/>
  </>
}
