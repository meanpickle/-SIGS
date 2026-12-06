import React,{useState,useEffect} from 'react'
import Icon from './Icon'
import {publicDemo} from '../publicDemo'
const status={SENT:'已发送',DELIVERED:'已送达',ACKNOWLEDGED:'已接手',RESOLVED:'已处理'}
export default function ChildView({data,event,online,send}){
 const [tab,setTab]=useState('brief'),[exporting,setExport]=useState(false)
 const active=event&&event.status!=='RESOLVED'
 useEffect(()=>{if(online&&event?.status==='SENT'){document.querySelector('.family-scroll')?.scrollTo(0,0);send({type:'SOS_RECEIPT',event_id:event.id})}},[event,online,send])
 const stories=data.life_stories||[],mem=data.memories||[],rem=data.reminders||[]
 const today=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
 const nowday=new Date().toLocaleDateString()
 const isToday=r=>r.created_at&&new Date(r.created_at.replace(' ','T')+'Z').toLocaleDateString()===nowday
 const updates=[...mem.map(r=>({...r,kind:'memory'})),...rem.map(r=>({...r,kind:'reminder'})),...(data.events||[]).map(r=>({...r,kind:'event'})),...stories.map(r=>({...r,kind:'story'}))].filter(isToday).sort((a,b)=>b.created_at.localeCompare(a.created_at))
 return <aside className="family"><div className="phone-grip"/><header className="family-head"><div className="family-symbol"><Icon name="family" size={24}/></div><div><span>子女端</span><h2>家人手记</h2></div><span className={'connection '+(online?'on':'')}><i/>{online?'已连接':'连接中'}</span></header>
 <div className="family-scroll">
 {active&&<section className="family-sos" role="alert"><div><Icon name="SOS"/><b>长辈发来求助</b></div><p>{event.trigger_text}</p><strong>{status[event.status]}</strong>{event.status==='DELIVERED'&&<button disabled={!online} onClick={()=>send({type:'SOS_ACK',event_id:event.id,handler_name:'小张'})}>我来接手处理</button>}{event.status==='ACKNOWLEDGED'&&<button disabled={!online} onClick={()=>send({type:'SOS_RESOLVE',event_id:event.id})}>标记处理完毕</button>}</section>}
 <div className="tabs" role="tablist"><button role="tab" aria-selected={tab==='brief'} onClick={()=>setTab('brief')}>温情日报</button><button role="tab" aria-selected={tab==='stories'} onClick={()=>setTab('stories')}>人生故事{stories.length>0?' · '+stories.length:''}</button></div>
 {tab==='brief'?<><div className="day-card"><div className="line-date"><span/> {today}</div><h3>今天的牵挂</h3><p>{updates.length?'今天有 '+updates.length+' 条分享与记录':'今天还没有新的分享'}</p><svg aria-hidden="true" viewBox="0 0 110 86"><g fill="none" stroke="#c9bd98" strokeWidth="2"><path d="M20 88Q80 55 77 4M42 74Q26 49 36 37q16 9 15 27m5-10q-6-24 6-35 11 15 1 28m4-8q4-20 22-21-1 16-17 23m-18 18q12-20 34-20-6 18-33 23"/></g></svg></div>
 <h3 className="section-title"><Icon name="heart" size={18}/>家庭动态</h3>
 {updates.length?<div className="updates">{updates.map(r=><article key={r.kind+r.id}><span className="feed-dot"/><div><b>{r.kind==='story'?r.title:r.kind==='event'?'家人求助 · '+status[r.status]:r.kind==='reminder'?(r.status==='CONFIRMED'?'长辈已确认提醒':'已送出用药提醒'):r.category==='health_clue'?'温情关怀建议':'长辈分享了近况'}</b><p>{r.kind==='story'?r.chat_prompt:r.kind==='event'?r.trigger_text:r.kind==='reminder'?'按长辈自己的用药安排核对。':r.category==='health_clue'?'下次通话，问问最近休息得怎么样。':'可以找个方便的时间聊聊。'}</p>{r.kind==='story'&&<button className="text-link" onClick={()=>setTab('stories')}>翻开故事 <Icon name="arr" size={13}/></button>}</div></article>)}</div>:<div className="empty-note"><Icon name="tea" size={32}/><b>等一段家常</b><p>长辈愿意分享的往事和提醒，会出现在这里。</p></div>}</>:<><h3 className="section-title"><Icon name="book" size={19}/>人生故事集</h3>{stories.length?stories.map(r=><article className="story-card" key={r.id}><small>家庭记忆</small><h3>{r.title}</h3><p>{r.summary}</p>{r.source_quote&&<blockquote>“{r.source_quote}”</blockquote>}<footer>通话时问问 · {r.chat_prompt}</footer></article>):<div className="empty-note"><Icon name="book" size={32}/><b>还没有分享的故事</b><p>聊聊年轻时的工作或童年的趣事，第一张故事卡就从这里开始。</p></div>}</>}
 </div>{!publicDemo&&<div className="family-bottom">{exporting&&<div className="export-links"><a href="/api/export/memories?scope=family&format=md" download>Markdown 文集</a><a href="/api/export/memories?scope=family&format=json" download>JSON 数据</a></div>}<button onClick={()=>setExport(!exporting)} aria-expanded={exporting}><Icon name="download" size={19}/>导出家庭记忆<Icon name="down" size={15}/></button></div>}</aside>
}
