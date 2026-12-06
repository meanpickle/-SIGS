import React,{useState} from 'react'
import Icon from './Icon'
export default function DemoToolbar({dnd,act,sound,setSound,online}){
 const [open,setOpen]=useState(false),[msg,setMsg]=useState(''),[pending,setPending]=useState(false)
 async function post(route,body){
  setPending(true);setMsg('')
  try{let r=await fetch('/api/demo/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});let b=await r.json();setMsg(r.ok?'已同步到双屏。':b.detail||'请稍后重试。')}
  catch{setMsg('本机服务未连接。')}finally{setPending(false)}
 }
 return <><header className="top"><div className="brand"><span><Icon name="fox" size={24}/></span>看山伴老</div><div className="top-right"><span className={'socket-state '+(online?'online':'')}><i/>{online?'本机双屏':'正在连接'}</span><button className="setting" onClick={()=>setOpen(!open)} aria-expanded={open}><Icon name="sliders" size={16}/> 演示与设置 <Icon name="down" size={14}/></button></div></header>
 {open&&<div className="toolbar"><div className="toolbar-group"><b>路演控制</b><button disabled={pending} onClick={()=>post('trigger_proactive')}>午后关怀</button><button disabled={pending} onClick={()=>post('trigger_reminder')}>用药提醒</button><button onClick={()=>window.confirm('清空本机演示的故事、记忆、提醒和求助记录？此操作无法撤销。')&&post('reset',{confirm:'RESET'})}>重置演示</button></div>
 <div className="toolbar-group"><b>长辈设置</b><button aria-pressed={dnd} disabled={!online} onClick={()=>act('DND',{enabled:!dnd})}>免打扰 · {dnd?'开':'关'}</button><button aria-pressed={sound} onClick={()=>setSound(!sound)}>语音朗读 · {sound?'开':'关'}</button><a href="/api/export/memories?scope=elder&format=md" download>个人文集 MD ↓</a><a href="/api/export/memories?scope=elder&format=json" download>个人 JSON ↓</a></div>{msg&&<small role="status">{msg}</small>}</div>}</>
}
