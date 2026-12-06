import React,{useState} from 'react'
import Icon from './Icon'
import {setReviewCode} from '../publicDemo'
export default function DemoToolbar({dnd,act,sound,setSound,online,demoCommand,navigation,onHome,isHome}){
 const [open,setOpen]=useState(false),[msg,setMsg]=useState(''),[pending,setPending]=useState(false)
 async function post(route,body){
  if(demoCommand){demoCommand(route);setMsg('已同步到双屏。');return}
  setPending(true);setMsg('')
  try{let r=await fetch('/api/demo/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});let b=await r.json();setMsg(r.ok?'已同步到双屏。':b.detail||'请稍后重试。')}
  catch{setMsg('本机服务未连接。')}finally{setPending(false)}
 }
 const brand=<><span><Icon name="fox" size={24}/></span>看山伴老</>
 return <><header className="top">
  {onHome?<button className="brand" onClick={onHome} aria-label="看山伴老，陪伴首页" aria-current={isHome?'page':undefined}>{brand}</button>:<div className="brand">{brand}</div>}
  {navigation}
  <div className="top-right"><span className={'socket-state '+(online?'online':'')}><i/>{online?(demoCommand?'双屏体验':'本机双屏'):'正在连接'}</span><button className="setting" onClick={()=>setOpen(!open)} aria-expanded={open}><Icon name="sliders" size={16}/> 演示与设置 <Icon name="down" size={14}/></button></div>
 </header>
 {open&&<div className="toolbar"><div className="toolbar-group"><b>路演控制</b><button disabled={pending} onClick={()=>post('trigger_proactive')}>午后关怀</button><button disabled={pending} onClick={()=>post('trigger_reminder')}>用药提醒</button>{demoCommand&&<button onClick={()=>post('share_story')}>分享示例故事</button>}<button onClick={()=>window.confirm('清空当前演示的故事、记忆、提醒和求助记录？此操作无法撤销。')&&post('reset',{confirm:'RESET'})}>重置演示</button></div>
 <div className="toolbar-group"><b>长辈设置</b><button aria-pressed={dnd} disabled={!online} onClick={()=>act('DND',{enabled:!dnd})}>免打扰 · {dnd?'开':'关'}</button><button aria-pressed={sound} onClick={()=>setSound(!sound)}>语音朗读 · {sound?'开':'关'}</button>{!demoCommand&&<><a href="/api/export/memories?scope=elder&format=md" download>个人文集 MD ↓</a><a href="/api/export/memories?scope=elder&format=json" download>个人 JSON ↓</a></>}</div>
 {demoCommand&&<form className="toolbar-group" onSubmit={event=>{event.preventDefault();setReviewCode(new FormData(event.currentTarget).get('reviewCode'));event.currentTarget.reset();setMsg('已应用评审体验码。有效性将在请求时核验。')}}>
   <label>评审体验码 <input name="reviewCode" type="password" autoComplete="off" maxLength={128} placeholder="仅评审填写"/></label><button>应用</button>
 </form>}
 {msg&&<small role="status">{msg}</small>}</div>}</>
}
