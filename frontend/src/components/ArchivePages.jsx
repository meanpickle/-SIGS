import React, {useState} from 'react'
import useVoice from '../hooks/useVoice'

export default function ArchivePages({page,data,history,back}) {
 const [query,setQuery]=useState(''),[selected,setSelected]=useState(null),[notice,setNotice]=useState('')
 const voice=useVoice(setQuery,()=>{},setNotice)
 const stories=data.life_stories||[]
 const story=stories.find(item=>item.id===selected)||stories[0]
 const events=[...(data.reminders||[]),...(data.events||[])].sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''))
 const statuses={PENDING:'待提醒',REMINDED:'已提醒',CONFIRMED:'已确认',SENT:'已发送',DELIVERED:'已送达',ACKNOWLEDGED:'家人已接手',RESOLVED:'已处理'}
 function readStory(){window.speechSynthesis?.cancel();if(window.speechSynthesis){const speech=new SpeechSynthesisUtterance(story.summary);speech.lang='zh-CN';speech.rate=.85;window.speechSynthesis.speak(speech)}}
 return <section className="archive-page"><header><h1>{{history:'查聊天记录',events:'事件档案',stories:'我的人生故事'}[page]}</h1><button onClick={back}>← 回去和看山聊聊</button></header>
 {page==='history'&&<><p>王奶奶，想找哪次聊天？说个人名或一件事就行。</p><div className="archive-search"><input aria-label="查找聊天记录" placeholder="输入想找的人或事情" value={query} onChange={e=>setQuery(e.target.value)}/><button onClick={voice.start}>{voice.listening?'说完了':'说话找找'}</button></div><p role="status">{notice||voice.heard||'这里记录本次打开页面后聊过的话。'}</p>{history.filter(item=>item.text.includes(query.trim())).map((item,index)=><article key={item.id+'-'+index}><strong>{item.role}</strong><p>{item.text}</p></article>)}{!history.some(item=>item.text.includes(query.trim()))&&<p>还没有找到，换个词试试，或者回去和看山聊聊。</p>}</>}
 {page==='events'&&<><p>王奶奶，您提过的事，都按日子记在这儿了。</p>{events.map((item,index)=><article key={index}><small>{item.remind_time||item.created_at}</small><h2>{item.title||'向家人求助'}</h2><p>{item.trigger_text}</p><strong>{statuses[item.status]||item.status}</strong></article>)}{!events.length&&<p>暂时没有记下的事。您可以和看山说说想提醒的事情。</p>}</>}
 {page==='stories'&&(story?<div className="story-layout"><nav aria-label="故事章节"><h2>想读哪一章？</h2>{stories.map(item=><button key={item.id} aria-pressed={story.id===item.id} onClick={()=>{window.speechSynthesis?.cancel();setSelected(item.id)}}>{item.title}</button>)}</nav><article><h2>{story.title}</h2>{story.source_quote&&<blockquote>我的原话<p>“{story.source_quote}”</p></blockquote>}<small>看山帮我整理的故事</small><p>{story.summary}</p><div className="story-actions"><button onClick={readStory}>读给我听</button><button onClick={()=>window.speechSynthesis?.cancel()}>停止朗读</button><button onClick={back}>我还想讲讲</button></div><a href="/api/export/memories?scope=elder&format=md" download>下载我的故事</a></article></div>:<p>王奶奶，讲讲年轻时的故事吧，我帮您慢慢整理。</p>)}
 </section>
}
