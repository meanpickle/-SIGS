import React,{useState,useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import ElderView from './components/ElderView'
import ChildView from './components/ChildView'
import DemoToolbar from './components/DemoToolbar'
import useWebSocket from './hooks/useWebSocket'
import './style.css'
const blank={life_stories:[],memories:[],reminders:[],events:[]}
const initial={pet_mood:'idle',speech_text:'正在连接本机陪伴室。',ui_card:{card_type:'NONE',title:'',buttons:[]}}
function utc(){return new Date().toISOString().replace('T',' ').slice(0,19)}
function merge(list,r){let old=list.find(x=>x.id===r.id);return [{created_at:utc(),...old,...r},...list.filter(x=>x.id!==r.id)]}
function App(){
 const [view,setView]=useState(initial),[data,setData]=useState(blank),[event,setEvent]=useState(null),[dnd,setDnd]=useState(false)
 const [sound,changeSound]=useState(()=>localStorage.getItem('kanshan.sound')!=='off')
 const setSound=v=>{localStorage.setItem('kanshan.sound',v?'on':'off');changeSound(v)}
 const elder=useWebSocket('elder',p=>{if(p.type==='ELDER_RENDER')setView(p);if(p.type==='SETTINGS')setDnd(p.dnd)})
 const child=useWebSocket('child',p=>{
  if(p.type==='SNAPSHOT'){setData(p);setEvent(p.events.find(x=>x.status!=='RESOLVED')||null)}
  if(p.type==='SOS_ALERT'){setEvent(p);setData(d=>({...d,events:merge(d.events,p)}))}
  if(p.type==='CHILD_FEED_UPDATE'){
   const k=({LIFE_STORY:'life_stories',REMINDER:'reminders',MEMORY:'memories',CARE_HINT:'memories'})[p.feed_type]
   if(k)setData(d=>({...d,[k]:merge(d[k],p.data)}))
  }
 })
 const act=useCallback((action,payload={})=>elder.send({type:'UI_ACTION',action,payload}),[elder.send])
 return <div className="shell"><DemoToolbar {...{dnd,act,sound,setSound,online:elder.online&&child.online}}/><main><ElderView {...{view,dnd,act,sound,setSound,online:elder.online,send:elder.send}}/><ChildView {...{data,event,online:child.online,send:child.send}}/></main><footer className="page-foot">看山伴老 <span>·</span> 家庭双屏演示</footer></div>
}
createRoot(document.getElementById('root')).render(<App/>)

