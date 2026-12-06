import React,{useEffect,useRef,useState} from 'react'
import Icon from './Icon'
import MediaPlayer from './MediaPlayer'
import ProgramList from './ProgramList'
import useVoice from '../hooks/useVoice'
import {speak,stopSpeech} from '../speech'
import {demoRequest,publicDemo} from '../publicDemo'
import '../../../docs/room/scene.js'
const labels={song:['music','点歌听曲'],story:['book','听评书小说'],opera:['tv','看戏曲电视']}
export default function ElderView({view,dnd,online,send,act,sound,setSound,active}){
 const [typing,setTyping]=useState(false),[draft,setDraft]=useState(''),[notice,setNotice]=useState(''),[waiting,setWaiting]=useState(false)
 const [audio,setAudio]=useState(null),[audioState,setAudioState]=useState(''),[reading,setReading]=useState(false)
 const input=useRef(null),waitTimer=useRef(null)
 const c=view.ui_card,urgent=c.card_type==='SOS_ALERT'&&c.event.status!=='RESOLVED'
 function sayText(txt){
  if(!txt.trim())return
  if(publicDemo&&txt.trim().length>200){setNotice('在线问题最多 200 字。');return}
  if(waiting)return
  if(send({type:'USER_MESSAGE',text:txt.trim()})){setWaiting(true);clearTimeout(waitTimer.current);waitTimer.current=setTimeout(()=>setWaiting(false),150000);setDraft('');setTyping(false);setNotice('')}
  else setNotice('连接中，连上后请再发一次。')
 }
 const voice=useVoice(sayText,enabled=>act('LISTENING',{enabled}),m=>{setNotice(m);setTyping(true)})
 useEffect(()=>{if(typing)input.current?.focus()},[typing])
 useEffect(()=>{
   setWaiting(false);clearTimeout(waitTimer.current)
   if(urgent){voice.stop(false);setTyping(false);setNotice('');document.querySelector('.elder-head')?.scrollIntoView({block:'nearest'})}
   if(!publicDemo&&active&&sound&&!dnd&&online&&view.speech_text&&c.card_type!=='MEDIA_PLAYER'){
     return speak(view.speech_text)
   }
 },[view,sound,dnd,online,active])
 useEffect(()=>{if(!sound||dnd)stopSpeech()},[sound,dnd])
 useEffect(()=>{if(!online){voice.stop(false);setWaiting(false)}},[online])
 useEffect(()=>{
   setAudio(null);setAudioState('');setReading(false)
   if(!publicDemo||!active||!sound||dnd||waiting||voice.listening||!view.speechTicket)return
   const controller=new AbortController()
   let url
   setAudioState('正在生成看山语音…')
   demoRequest('/api/speech?ticket='+encodeURIComponent(view.speechTicket),{text:view.speech_text},controller.signal)
     .then(response=>response.blob()).then(blob=>{
       if(controller.signal.aborted)return
       url=URL.createObjectURL(blob);setAudio(url);setAudioState('')
     }).catch(error=>{if(!controller.signal.aborted)setAudioState(error.message)})
   return ()=>{controller.abort();if(url)URL.revokeObjectURL(url)}
 },[view,active,sound,dnd,waiting,voice.listening])
 useEffect(()=>()=>clearTimeout(waitTimer.current),[])
 const mood=voice.listening?'listening':view.pet_mood
 const kind=c.card_type
 return <section className={'elder '+(urgent?'urgent':'')} aria-label="长辈端">
 <div className="elder-head"><div className="room-title"><span className="sun-icon"><Icon name="sun" size={28}/></span><h1>王奶奶，您好呀！</h1></div><button className="sos" disabled={!online||urgent} onClick={()=>send({type:'SOS_TRIGGER',source:'BUTTON'})}><Icon name="SOS" size={28}/>一键呼救</button></div>
 {urgent?<div className={'sos-screen '+(c.event.status==='ACKNOWLEDGED'?'received':'')} role="alert"><Icon size={65} name={c.event.status==='ACKNOWLEDGED'?'check':'SOS'}/><h2>{c.event.status==='ACKNOWLEDGED'?'家人已接手':'正在呼叫家人'}</h2><p>{view.speech_text}</p><div>双屏演示 · 未呼叫急救服务</div></div>:<>
 {publicDemo?<div className="demo-room"><kanshan-room mode={voice.listening?'listen':waiting?'work':reading?'speech':kind==='MEDIA_PLAYER'?'music':undefined} inactive={active?undefined:''} gif-base={import.meta.env.BASE_URL+'kanshan'}/></div>:
 <div className={'scene '+(kind==='MEDIA_PLAYER'?'compact':'')}><img className="kanshan-animation" src={"/kanshan/"+(waiting||kind==="KNOWLEDGE"?"work":kind==="MEDIA_PLAYER"?"music":voice.listening||typing?"listen":"hello")+".gif"} alt="刘看山"/><span className="scene-tag"><i/> {voice.listening?'正在倾听':mood==='music'?'节目时间':view.tea?'午后茶叙':'看山在这里'}</span></div>}
 <div className="dialogue" aria-live="polite"><span className="speaker-name"><Icon name="fox" size={25}/> 看山</span><p>{voice.listening?(voice.heard||'慢慢说，我在听。'):waiting?'我听到了，稍等一下。':view.speech_text}</p></div>
 {publicDemo&&sound&&!dnd&&!waiting&&!voice.listening&&(audio?
   <audio controls autoPlay src={audio} aria-label="朗读看山的回答" onPlay={()=>setReading(true)} onPause={()=>setReading(false)} onEnded={()=>setReading(false)}/>:
   view.sampleSpeech?<button className="return" onClick={()=>{const sample=new Audio('/kanshan-greeting.wav');sample.play().catch(()=>setNotice('问候录音暂时无法播放。'))}}>试听看山的问候</button>:
   (audioState||view.onlineReply&&!view.speechTicket)&&<p className="notice" role="status">{audioState||'团队语音暂未启用，可以阅读文字回答。'}</p>)}
 <div className="intent">
 {kind==='QUICK_MENU'&&<div className="choices">{Object.entries(labels).map(([key,[ic,t]])=><button key={key} className={'choice '+key} disabled={!online} onClick={()=>act(key==='song'?'CATALOG':'PLAY',{category:key})}><Icon name={ic} size={31}/>{t}</button>)}</div>}
 {(kind==='RIDDLE'||kind==='RIDDLE_END')&&<div className="chat-ideas">{kind==='RIDDLE'&&<><button onClick={()=>sayText('给我一点提示')}>给个提示</button><button onClick={()=>sayText('揭晓答案')}>揭晓答案</button></>}<button onClick={()=>sayText(kind==='RIDDLE'?'换一道':'再给我出个谜语')}>再猜一道</button></div>}
 {kind==='CATALOG'&&<ProgramList key={c.category+'/'+c.query} card={c} act={act} canImport={!publicDemo}/>}
 {kind==='QUICK_MENU'&&<div className="chat-ideas"><button disabled={!online||waiting} onClick={()=>sayText('给我出一个简单的谜语，先别告诉我答案。')}>一起猜谜</button><button disabled={!online||waiting} onClick={()=>sayText('给我讲个有意思的生活小知识。')}>聊个小知识</button></div>}
 {kind==='NONE'&&!waiting&&<div className="chat-ideas"><button onClick={()=>sayText('把刚才的回答说得更简单一点。')}>说简单点</button><button onClick={()=>sayText('就刚才的话题，再举个具体的例子。')}>再举个例子</button></div>}
 {view.pending_reminder&&kind!=='REMINDER'&&<button className="return" onClick={()=>act('SHOW_REMINDER')}>查看待确认提醒</button>}
 {kind==='MEDIA_PLAYER'&&<MediaPlayer key={c.item.id} card={c} act={act} connected={online}/>}
 {kind==='REMINDER'&&<div className="action-card"><Icon name="bell"/><strong>{c.title}</strong><button className="solid" onClick={()=>act('CONFIRM_REMINDER',{reminder_id:c.reminder_id})}>我已确认</button></div>}
 {kind==='KNOWLEDGE'&&<div className="knowledge"><b>{c.title}</b>{c.url&&<a href={c.url} target="_blank" rel="noreferrer">查看科普出处 ↗<small>{c.source}</small></a>}</div>}
 {kind!=='QUICK_MENU'&&<button className="return" onClick={()=>act('MENU')}>返回节目菜单 <Icon name="arr"/></button>}
 </div></>}
 <div className="input-area">{notice&&<div role="status" className="notice">{notice}</div>}
 {typing&&!urgent&&<form onSubmit={e=>{e.preventDefault();sayText(draft)}}><input aria-label="输入想说的话" ref={input} maxLength={publicDemo?200:3000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="把想说的话写在这里…" /><button disabled={!draft.trim()||!online||waiting} className="solid">发送</button></form>}
 {!urgent&&<div className="talk-row"><button className={'talk '+(voice.listening?'listening':'')} disabled={!online} onClick={()=>{if(!voice.listening)document.querySelectorAll(".media-card audio,.media-card video").forEach(el=>el.pause());voice.start()}}><Icon name="mic" size={32}/>{voice.listening?'说好了，发送':'点一下，说话'}</button><button className="type-btn" disabled={!online} onClick={()=>{voice.stop(false);setNotice('');setTyping(!typing)}}><Icon name="keyboard" size={28}/>{typing?'收起':'我想打字'}</button></div>}
 </div></section>
}

