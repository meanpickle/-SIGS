import React, {useEffect, useState, useMemo} from 'react'
import usePreferredVoice from '../hooks/usePreferredVoice'
import {speak,stopSpeech} from '../speech'
import {publicDemo} from '../publicDemo'
import {conversations, byTopic, playbackLog, routineLog, clockOf} from '../lib/organize'
import LifeStories from './LifeStories'

export default function ArchivePages({page,data,history,archiveTarget,back}) {
 const [query,setQuery]=useState(''),[selected,setSelected]=useState(null),[notice,setNotice]=useState('')
 const [shelf,setShelf]=useState('talk'),[openThread,setOpenThread]=useState(null)
 const voice=usePreferredVoice(publicDemo&&page==='history',text=>{setQuery(text);setNotice('')},()=>{},(message,partial)=>{
  setNotice(message)
  if(partial)setQuery(value=>value||partial)
 })
 const threads=useMemo(()=>conversations(history),[history])
 const plays=useMemo(()=>playbackLog(history),[history])
 const routines=useMemo(()=>routineLog(history),[history])
 const needle=query.trim()
 const found=useMemo(()=>needle?threads.filter(t=>t.title.includes(needle)||t.topic.includes(needle)||t.turns.some(m=>m.text.includes(needle))):threads,[threads,needle])
 const groups=useMemo(()=>byTopic(found),[found])
 const detail=openThread&&threads.find(t=>t.id===openThread)
 const stories=[...(data.private_stories||[]),...(data.life_stories||[])].sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'')||b.id-a.id)
 const story=stories.find(item=>item.id===selected)||stories[0]
 const events=[...(data.reminders||[]),...(data.events||[])].sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''))
 const plans=data.plans||[]
 const statuses={PENDING:'待提醒',REMINDED:'已提醒',CONFIRMED:'已确认',SENT:'已发送',DELIVERED:'已送达',ACKNOWLEDGED:'家人已接手',RESOLVED:'已处理'}
 useEffect(()=>()=>stopSpeech(),[page])
 useEffect(()=>{if(page!=='history')voice.stop(false)},[page])
 useEffect(()=>{
  if(page==='events'&&archiveTarget)document.getElementById(`archived-plan-${archiveTarget}`)?.focus()
 },[page,archiveTarget])
 function readStory(){speak(story.summary)}
 return <section className={publicDemo&&page==='stories'?'archive-page story-archive':'archive-page'}><header><h1>{{history:'查聊天记录',events:'事件档案',stories:'我的人生故事'}[page]}</h1><button onClick={back}>← 回去和看山聊聊</button></header>
 {page==='history'&&(detail
  ?<div className="thread-detail"><button className="thread-back" onClick={()=>setOpenThread(null)}>← 回到记录目录</button><small>{detail.topic} · {clockOf(detail.at)}</small><h2>{detail.title}</h2><div className="thread-flow">{detail.turns.map((m,i)=><p key={i} className={m.role==='您说'?'mine':'his'}><strong>{m.role}</strong>{m.text}</p>)}</div><button className="return" onClick={back}>就这件事再聊聊</button></div>
  :<><div className="shelf-tabs" role="tablist"><button role="tab" aria-selected={shelf==='talk'} onClick={()=>setShelf('talk')}>聊过的话题{threads.length?' · '+threads.length:''}</button><button role="tab" aria-selected={shelf==='play'} onClick={()=>setShelf('play')}>听过的节目{plays.length?' · '+plays.length:''}</button><button role="tab" aria-selected={shelf==='note'} onClick={()=>setShelf('note')}>提醒与求助{routines.length?' · '+routines.length:''}</button></div>
  {shelf==='talk'&&<><p>王奶奶，想找哪次聊天？说个人名或一件事就行。</p><div className="archive-search"><input aria-label="查找聊天记录" placeholder="输入想找的人或事情" value={query} onChange={e=>setQuery(e.target.value)}/><button disabled={['starting','finishing'].includes(voice.phase)} onClick={()=>{setNotice('');voice.start()}}>{voice.phase==='starting'?'正在打开麦克风…':voice.phase==='finishing'?'正在识别…':voice.listening?'说完了':'说话找找'}</button></div><p role="status">{notice||voice.heard||(voice.cloud?'语音由在线服务转成搜索词。':'聊过的话按话题收在一起，点开能看全文。')}</p>
   {groups.map(g=><section className="topic-group" key={g.topic}><h2>{g.topic}<span>{g.items.length} 次</span></h2>{g.items.map(t=><article className="thread-card" key={t.id}><div><h3>{t.title}</h3><small>{clockOf(t.at)} · {t.turns.filter(m=>m.role==='您说').length} 个问题</small></div><button onClick={()=>setOpenThread(t.id)}>看看说了什么</button></article>)}</section>)}
   {!groups.length&&<p>{needle?'没找到这件事，换个词试试。':'还没有聊过的话题。回去和看山说几句，这里就会记上。'}</p>}</>}
  {shelf==='play'&&<><p>这些是您听过的节目。</p>{plays.map(p=><article className="play-row" key={p.id}><div><h3>{p.title}</h3><small>{clockOf(p.at)}{p.actions>1?' · 操作过 '+p.actions+' 次':''}</small></div></article>)}{!plays.length&&<p>还没有听过节目。回去说一声"点歌听曲"就行。</p>}</>}
  {shelf==='note'&&<><p>提醒和求助单独记在这儿。</p>{routines.map(r=><article className="note-row" key={r.id}><small>{clockOf(r.at)}</small><strong>{r.kind}</strong><p>{r.text}</p></article>)}{!routines.length&&<p>今天还没有提醒或求助记录。</p>}</>}
  </>)}
 {page==='events'&&<>{plans.length>0&&<section><h2>聊天里提到的安排</h2><p>这里记录您提到的时间和事项。</p>{plans.map(plan=><article className="note-row" key={plan.id} id={`archived-plan-${plan.id}`} tabIndex={-1}><small>{plan.when}</small><strong>{plan.title}</strong></article>)}</section>}
 {events.map((item,index)=><article key={index}><small>{item.remind_time||item.created_at}</small><h2>{item.title||'向家人求助'}</h2><p>{item.trigger_text}</p><strong>{statuses[item.status]||item.status}</strong></article>)}
 {!events.length&&!plans.length&&<p>暂时没有记下的事。可以和看山说「明天下午三点，我要去医院复查」。</p>}</>}
 {page==='stories'&&(publicDemo?<LifeStories archived={stories} initialStory={archiveTarget}/>:story?<div className="story-layout"><nav aria-label="故事章节"><h2>想读哪一章？</h2>{stories.map(item=><button key={item.id} aria-pressed={story.id===item.id} onClick={()=>{stopSpeech();setSelected(item.id)}}>{item.title}</button>)}</nav><article><h2>{story.title}</h2>{story.source_quote&&<blockquote>我的原话<p>“{story.source_quote}”</p></blockquote>}<small>看山帮我整理的故事</small><p>{story.summary}</p><div className="story-actions"><button onClick={readStory}>读给我听</button><button onClick={()=>stopSpeech()}>停止朗读</button><button onClick={back}>我还想讲讲</button></div><a href="/api/export/memories?scope=elder&format=md" download>下载我的故事</a></article></div>:<p>王奶奶，讲讲年轻时的故事吧，我帮您慢慢整理。</p>)}
 </section>
}
