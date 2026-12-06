import React,{useEffect,useRef,useState} from 'react'
import Icon from './Icon'
import MediaPlayer from './MediaPlayer'
import ProgramList from './ProgramList'
import AppearanceEditor, {readAppearance} from './AppearanceEditor'
import usePreferredVoice from '../hooks/usePreferredVoice'
import {speak,speakWithSystem,stopSpeech} from '../speech'
import {demoRequest,publicDemo,resolveSongRequest} from '../publicDemo'
import '../../../docs/room/scene.js'
const labels={song:['music','点歌听曲'],story:['book','听评书小说'],opera:['tv','看戏曲电视']}
export default function ElderView({view,dnd,online,send,act,sound,setSound,active,archived,openArchive,openFamily,familyOpen}){
 const [typing,setTyping]=useState(false),[draft,setDraft]=useState(''),[notice,setNotice]=useState(''),[waiting,setWaiting]=useState(false)
 const [audio,setAudio]=useState(null),[audioState,setAudioState]=useState(''),[reading,setReading]=useState(false)
 const [failedTicket,setFailedTicket]=useState(null),[systemNotice,setSystemNotice]=useState('')
 const [appearance,setAppearance]=useState(readAppearance),[editingAppearance,setEditingAppearance]=useState(false)
 const input=useRef(null),waitTimer=useRef(null),sampleAudio=useRef(null),intent=useRef(null)
 const autoSpoken=useRef(null),systemPlayback=useRef(null)
 const c=view.ui_card,kind=c.card_type,urgent=kind==='SOS_ALERT'&&c.event.status!=='RESOLVED'
 const roomLayout=publicDemo&&!urgent
 function sayText(txt){
  if(!txt.trim())return
  const songRequest=publicDemo?resolveSongRequest(txt):null
  if(songRequest){
   setDraft('')
   setTyping(false)
   if(songRequest.item){
    setNotice('')
    act('PLAY',{category:'song',id:songRequest.item.id})
   }else{
    setNotice('歌单里暂时没有匹配到这首歌，您可以从点歌列表中选择。')
    act('CATALOG',{category:'song'})
   }
   return
  }
  if(publicDemo&&txt.trim().length>200){setDraft(txt);setTyping(true);setNotice('在线问题最多 200 字，请缩短后发送。');return}
  if(waiting)return
  if(send({type:'USER_MESSAGE',text:txt.trim()})){setWaiting(true);clearTimeout(waitTimer.current);waitTimer.current=setTimeout(()=>setWaiting(false),150000);setDraft('');setTyping(false);setNotice('')}
  else {setDraft(txt);setTyping(true);setNotice('暂时无法发送，文字已保留，请稍后重试。')}
 }
 const voice=usePreferredVoice(publicDemo,sayText,enabled=>act('LISTENING',{enabled}),(message,partial)=>{
   const keyboard=/Win/i.test(navigator.platform)
     ? ' 也可以在输入框按 Win + H 听写。'
     : ' 也可以使用设备键盘上的听写功能。'
   setNotice(message+keyboard)
   if(partial)setDraft(value=>value||partial)
   setTyping(true)
   input.current?.focus()
 })
 function toggleVoice(){
   if(!voice.listening){
     setNotice('')
     sampleAudio.current?.pause()
     document.querySelectorAll('.media-card audio,.media-card video').forEach(media=>media.pause())
   }
   voice.start()
 }
 function playSample(){
   sampleAudio.current ??= new Audio('/kanshan-greeting.wav')
   sampleAudio.current.play().catch(()=>setNotice('问候录音暂时无法播放。'))
 }
 function playSystemReply(){
   setSystemNotice('')
   sampleAudio.current?.pause()
   systemPlayback.current=speakWithSystem(view.speech_text,{
     onStart:()=>setReading(true),
     onEnd:()=>setReading(false),
     onError:setSystemNotice,
   })
 }
 useEffect(()=>{if(typing)input.current?.focus()},[typing])
 useEffect(()=>{setWaiting(false);clearTimeout(waitTimer.current)},[view])
 useEffect(()=>{
   if(urgent){voice.stop(false);setTyping(false);setNotice('');document.querySelector('.elder-head')?.scrollIntoView({block:'nearest'})}
   if(!publicDemo&&active&&sound&&!dnd&&online&&view.speech_text&&c.card_type!=='MEDIA_PLAYER'){
     return speak(view.speech_text)
   }
 },[view,sound,dnd,online,active])
 useEffect(()=>{if(!sound||dnd)stopSpeech()},[sound,dnd])
 useEffect(()=>{
   if(!active||!online){
     voice.stop(false)
     sampleAudio.current?.pause()
   }
   if(!online)setWaiting(false)
 },[active,online])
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
     }).catch(()=>{
       if(controller.signal.aborted)return
       setAudioState('')
       setFailedTicket(view.speechTicket)
     })
   return ()=>{controller.abort();if(url)URL.revokeObjectURL(url)}
 },[view,active,sound,dnd,waiting,voice.listening])
 const useSystem=publicDemo&&active&&sound&&!dnd&&!waiting&&!voice.listening
   &&view.onlineReply&&Boolean(view.speech_text)&&(!view.speechTicket||failedTicket===view.speechTicket)
 useEffect(()=>{
   if(!useSystem){
     systemPlayback.current?.()
     setSystemNotice('')
     return
   }
   if(autoSpoken.current===view)return
   autoSpoken.current=view
   playSystemReply()
 },[useSystem,view])
 useEffect(()=>()=>{clearTimeout(waitTimer.current);sampleAudio.current?.pause()},[])
 useEffect(()=>()=>systemPlayback.current?.(),[])
 useEffect(()=>{
  if(publicDemo&&active&&(kind==='CATALOG'||kind==='MEDIA_PLAYER'))intent.current?.focus()
 },[active,kind])
 const mood=voice.listening?'listening':view.pet_mood
 const triggerSOS=()=>send({type:'SOS_TRIGGER',source:'BUTTON'})
 return <section className={'elder '+(urgent?'urgent':roomLayout?'review-room':'')} aria-label="长辈端">
 {!roomLayout&&<div className="elder-head"><div className="room-title"><span className="sun-icon"><Icon name="sun" size={28}/></span><h1>王奶奶，您好呀！</h1></div><button className="sos" disabled={!online||urgent} onClick={triggerSOS}><Icon name="SOS" size={28}/>一键呼救</button></div>}
 {urgent?<div className={'sos-screen '+(c.event.status==='ACKNOWLEDGED'?'received':'')} role="alert"><Icon size={65} name={c.event.status==='ACKNOWLEDGED'?'check':'SOS'}/><h2>{c.event.status==='ACKNOWLEDGED'?'家人已接手':'正在呼叫家人'}</h2><p>{view.speech_text}</p><div>双屏演示 · 未呼叫急救服务</div></div>:<>
 {roomLayout?<kanshan-room appearance={JSON.stringify(appearance)} mode={voice.listening?'listen':waiting?'work':reading?'speech':kind==='MEDIA_PLAYER'?'music':undefined} inactive={active?undefined:''} gif-base={import.meta.env.BASE_URL+'kanshan'}/>:
 <div className={'scene '+(kind==='MEDIA_PLAYER'?'compact':'')}><img className="kanshan-animation" src={"/kanshan/"+(waiting||kind==="KNOWLEDGE"?"work":kind==="MEDIA_PLAYER"?"music":voice.listening||typing?"listen":"hello")+".gif"} alt="刘看山"/><span className="scene-tag"><i/> {voice.listening?'正在倾听':mood==='music'?'节目时间':view.tea?'午后茶叙':'看山在这里'}</span></div>}
 <div className="conversation">
 <div className="dialogue"><span className="speaker-name"><Icon name="fox" size={25}/> {roomLayout?'刘看山':'看山'}</span>
 {roomLayout&&kind==='QUICK_MENU'&&view.sampleSpeech&&<h1>王奶奶，您好呀！</h1>}
 <p aria-live="polite">{voice.listening?(voice.heard||(voice.phase==='starting'?'正在打开麦克风…':voice.phase==='finishing'?'正在识别刚才的话…':'慢慢说，我在听。')):waiting?'我听到了，稍等一下。':view.speech_text}</p></div>
 {archived&&<div className="chat-ideas" aria-live="polite">
   {archived.plans>0&&<button onClick={()=>openArchive('events',archived.planId)}>已记下 {archived.plans} 项安排 · 查看事件档案</button>}
   {archived.stories>0&&<button onClick={()=>openArchive('stories',archived.storyId)}>已记下 {archived.stories} 段往事 · 查看人生故事</button>}
 </div>}
 {publicDemo&&sound&&!dnd&&!waiting&&!voice.listening&&(audio?
   <audio controls autoPlay src={audio} aria-label="朗读看山的回答" onPlay={()=>setReading(true)} onPause={()=>setReading(false)} onEnded={()=>setReading(false)} onError={()=>{setAudio(null);setReading(false);setFailedTicket(view.speechTicket)}}/>:
   view.sampleSpeech?<button className="return" onClick={playSample}>试听看山的问候</button>:
   useSystem?<div>
     <button className="return" onClick={reading?()=>systemPlayback.current?.():playSystemReply}>
       {reading?'停止朗读':'用系统语音朗读'}
     </button>
     {systemNotice&&<p className="notice" role="status">{systemNotice}</p>}
   </div>:audioState&&<p className="notice" role="status">{audioState}</p>)}
 </div>
 {roomLayout&&<div className="review-room-family" role="group" aria-label="装扮、家人手记和求助">
  <button type="button" aria-haspopup="dialog" onClick={()=>setEditingAppearance(true)}>装扮</button>
  <button className="review-family-button" aria-controls="family-notes" aria-expanded={familyOpen} onClick={openFamily}><Icon name="heart" size={18}/>家人手记</button>
  <button className="sos" disabled={!online} onClick={triggerSOS}><Icon name="SOS" size={18}/>演示求助</button>
 </div>}
 {roomLayout&&editingAppearance&&<AppearanceEditor appearance={appearance} onCancel={()=>setEditingAppearance(false)}
  onSave={value=>{setAppearance(value);setEditingAppearance(false)}}/>}
 <div className="intent" ref={intent} tabIndex={roomLayout?-1:undefined}>
 {kind==='QUICK_MENU'&&<div className="choices">{Object.entries(labels).filter(([key])=>!roomLayout||key!=='song').map(([key,[ic,t]])=><button key={key} className={'choice '+key} disabled={!online} onClick={()=>act(key==='song'?'CATALOG':'PLAY',{category:key})}><Icon name={ic} size={31}/>{t}</button>)}</div>}
 {(kind==='RIDDLE'||kind==='RIDDLE_END')&&<div className="chat-ideas">{kind==='RIDDLE'&&<><button onClick={()=>sayText('给我一点提示')}>给个提示</button><button onClick={()=>sayText('揭晓答案')}>揭晓答案</button></>}<button onClick={()=>sayText(kind==='RIDDLE'?'换一道':'再给我出个谜语')}>再猜一道</button></div>}
 {kind==='CATALOG'&&<ProgramList key={c.category+'/'+c.query} card={c} act={act} canImport={!publicDemo}/>}
 {kind==='QUICK_MENU'&&<div className="chat-ideas"><button disabled={!online||waiting} onClick={()=>sayText('给我出一个简单的谜语，先别告诉我答案。')}>一起猜谜</button><button disabled={!online||waiting} onClick={()=>sayText('给我讲个有意思的生活小知识。')}>聊个小知识</button></div>}
 {kind==='NONE'&&!waiting&&<div className="chat-ideas"><button onClick={()=>sayText('把刚才的回答说得更简单一点。')}>说简单点</button><button onClick={()=>sayText('就刚才的话题，再举个具体的例子。')}>再举个例子</button></div>}
 {view.pending_reminder&&kind!=='REMINDER'&&<button className="return" onClick={()=>act('SHOW_REMINDER')}>查看待确认提醒</button>}
 {kind==='MEDIA_PLAYER'&&<MediaPlayer key={c.item.id} card={c} act={act} connected={online}/>}
 {kind==='REMINDER'&&<div className="action-card"><Icon name="bell"/><strong>{c.title}</strong><button className="solid" onClick={()=>act('CONFIRM_REMINDER',{reminder_id:c.reminder_id})}>我已确认</button></div>}
 {kind==='KNOWLEDGE'&&<div className="knowledge"><b>{c.title}</b>{c.url&&<a href={c.url} target="_blank" rel="noreferrer">查看科普出处 ↗<small>{c.source}</small></a>}</div>}
 {kind!=='QUICK_MENU'&&<button className="return" onClick={()=>act('MENU')}>返回节目菜单 <Icon name="arr"/></button>}
 </div>
 {roomLayout&&<button className="choice song review-room-music" disabled={!online} onClick={()=>act('CATALOG',{category:'song'})}>
  <Icon name="music" size={22}/>点歌听曲
 </button>}
 </>}
 <div className="input-area">{notice&&<div role="status" className="notice">{notice}
  {window.self!==window.top&&<p><a href={location.href} target="_blank" rel="noopener">在浏览器新窗口打开麦克风</a></p>}
 </div>}
 {typing&&!urgent&&<form onSubmit={e=>{e.preventDefault();voice.stop(false);sayText(draft)}}><input aria-label="输入想说的话" ref={input} maxLength={publicDemo?200:3000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="把想说的话写在这里…" /><button disabled={!draft.trim()||!online||waiting} className="solid">发送</button></form>}
 {!urgent&&<><div className="talk-row"><button className={'talk '+(voice.listening?'listening':'')} disabled={!online||waiting||voice.phase==='starting'||voice.phase==='finishing'} onClick={toggleVoice}><Icon name="mic" size={32}/>{voice.phase==='starting'?'正在打开麦克风…':voice.phase==='finishing'?'正在识别…':voice.listening?'说好了，发送':'点一下，说话'}</button><button className="type-btn" disabled={!online} onClick={()=>{voice.stop(false);setNotice('');setTyping(!typing)}}><Icon name="keyboard" size={28}/>{typing?'收起':'我想打字'}</button></div>
 {voice.cloud&&<p className="demo-note">语音由在线服务转成文字，每次最多 18 秒。</p>}</>}
 </div></section>
}

