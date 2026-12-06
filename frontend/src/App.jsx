import React,{useState,useCallback,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import ElderView from './components/ElderView'
import ChildView from './components/ChildView'
import DemoToolbar from './components/DemoToolbar'
import useWebSocket from './hooks/useWebSocket'
import './style.css'
import ArchivePages from './components/ArchivePages'
import KnowledgeSearch from './components/KnowledgeSearch'
import {publicDemo,usePublicDemo} from './publicDemo'
import './large-ui.css'
import './review-theme.css'
import './review-room.css'
const pages=[['home','陪伴首页'],['history','查聊天记录','聊天记录'],['events','事件档案'],['stories','我的人生故事','人生故事'],['knowledge','查资料']]
const blank={life_stories:[],private_stories:[],plans:[],memories:[],reminders:[],events:[]}
const initial={pet_mood:'idle',speech_text:'正在连接本机陪伴室。',ui_card:{card_type:'NONE',title:'',buttons:[]}}
function utc(){return new Date().toISOString().replace('T',' ').slice(0,19)}
function merge(list,r){let old=list.find(x=>x.id===r.id);return [{created_at:utc(),...old,...r},...list.filter(x=>x.id!==r.id)]}
function App(){
 const [page,setPage]=useState('home'),[history,setHistory]=useState([])
 const [storyTab,setStoryTab]=useState('read')
 const [view,setView]=useState(initial),[data,setData]=useState(blank),[event,setEvent]=useState(null),[dnd,setDnd]=useState(false)
 const [familyOpen,setFamilyOpen]=useState(false)
 const familyPanel=useRef(null)
 const activeEvent=Boolean(event&&event.status!=='RESOLVED')
 const [sound,changeSound]=useState(()=>localStorage.getItem('kanshan.sound')!=='off')
 const setSound=v=>{localStorage.setItem('kanshan.sound',v?'on':'off');changeSound(v)}
 function onElder(p){if(p.type==='ELDER_RENDER'){setView(p);if(p.speech_text)setHistory(h=>[...h,{id:Date.now(),role:'看山',text:p.speech_text,card:p.ui_card?.card_type||'NONE',item:p.ui_card?.item||null,at:new Date().toISOString()}])};if(p.type==='SETTINGS')setDnd(p.dnd)}
 function onChild(p){
  if(p.type==='SNAPSHOT'){setData(p);setEvent(p.events.find(x=>x.status!=='RESOLVED')||null)}
  if(p.type==='SOS_ALERT'){setEvent(p);setData(d=>({...d,events:merge(d.events,p)}))}
  if(p.type==='CHILD_FEED_UPDATE'){
   const k=({LIFE_STORY:'life_stories',PRIVATE_STORY:'private_stories',PLAN:'plans',REMINDER:'reminders',MEMORY:'memories',CARE_HINT:'memories'})[p.feed_type]
   if(k)setData(d=>({...d,[k]:merge(d[k],p.data)}))
  }
 }
 const localElder=useWebSocket('elder',onElder,!publicDemo)
 const localChild=useWebSocket('child',onChild,!publicDemo)
 const demo=usePublicDemo(onElder,onChild)
 const {elder,child}=publicDemo?demo:{elder:localElder,child:localChild}
 useEffect(()=>{if(view.ui_card?.card_type==='SOS_ALERT')setPage('home')},[view])
 const act=useCallback((action,payload={})=>elder.send({type:'UI_ACTION',action,payload}),[elder.send])
 const sendMessage=useCallback(p=>{const ok=elder.send(p);if(ok&&p.type==='USER_MESSAGE')setHistory(h=>[...h,{id:Date.now(),role:'您说',text:p.text,card:'ASK',at:new Date().toISOString()}]);return ok},[elder.send])
 function afternoonCare(){
  const shown=demo.showAfternoonCare()
  if(shown)setPage('home')
  return shown
 }
 function openFamily(){
  const panel=familyPanel.current
  panel.open=true
  panel.querySelector('summary').focus()
 }
 function navigate(key, storyView='read'){
  if(key==='stories')setStoryTab(storyView)
  setPage(key)
 }
 const navigation=<nav className="page-nav" aria-label="主要页面">{pages.map(([key,label,short])=>publicDemo&&key==='home'?null:
  <button key={key} aria-current={page===key?'page':undefined} onClick={()=>navigate(key)}>{publicDemo?(short||label):label}</button>)}</nav>
 return <div className={publicDemo?'shell review-shell':'shell'} data-review-page={publicDemo?page:undefined}>
  <DemoToolbar afternoonCare={publicDemo?afternoonCare:undefined} navigation={publicDemo?navigation:undefined}
   onHome={publicDemo?()=>setPage('home'):undefined} isHome={page==='home'} {...{dnd,act,sound,setSound,online:elder.online&&child.online}}/>
  {!publicDemo&&navigation}
  <main>
   <div hidden={page!=='home'}><ElderView active={page==='home'} archived={demo.archived} openArchive={key=>navigate(key,'saved')}
    {...{view,dnd,act,sound,setSound,online:elder.online,send:sendMessage,openFamily,familyOpen}}/></div>
   {page==='knowledge'&&<KnowledgeSearch/>}
   {page!=='home'&&page!=='knowledge'&&<ArchivePages page={page} data={data} history={history} storyTab={storyTab} back={()=>setPage('home')}/>}
   <details id="family-notes" className="family-panel" ref={familyPanel} onToggle={e=>setFamilyOpen(e.currentTarget.open)} open={activeEvent||undefined}>
    <summary onClick={()=>{
      if(publicDemo&&page==='home'&&familyPanel.current.open&&!activeEvent){
       requestAnimationFrame(()=>document.querySelector('.review-family-button')?.focus())
      }
    }}>家人手记与求助处理</summary><ChildView {...{data,event,online:child.online,send:child.send}}/>
   </details>
  </main>
  {publicDemo&&<p className="demo-note">演示聊天和家人手记只在当前页面保留。在线问答和搜索会发送您输入的文字，请勿填写个人信息。</p>}
  <footer className="page-foot">看山伴老 <span>·</span> 家庭双屏演示</footer>
 </div>
}
createRoot(document.getElementById('root')).render(<App/>)
