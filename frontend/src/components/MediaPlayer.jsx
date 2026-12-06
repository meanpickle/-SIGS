import React,{useEffect,useRef,useState} from 'react'
import Icon from './Icon'
export default function MediaPlayer({card,act,connected}){
 const lastCommand=useRef(null),ref=useRef(null),[playing,playState]=useState(false),[hint,setHint]=useState(''),volume=useRef(.65)
 const item=card.item,isVideo=item.category==='opera'
 function play(){ref.current?.play().catch(()=>setHint('点“播放”开始试听。'))}
 useEffect(()=>{
  let el=ref.current
  el.volume=card.louder ? 0.9 : volume.current;setHint('');play()
  return ()=>{el.pause();act('PLAYING',{enabled:false})}
 },[item.id])
 useEffect(()=>{if(connected&&ref.current&&!ref.current.paused)act('PLAYING',{enabled:true})},[connected])
 useEffect(()=>{
  const el=ref.current
  if(!card.command||card===lastCommand.current||!el)return
  lastCommand.current=card
  if(card.command==='pause')el.pause()
  if(card.command==='resume')play()
  if(card.command==='louder'||card.command==='quieter'){
   el.volume=Math.max(0,Math.min(1,el.volume+(card.command==='louder' ? 0.15 : -0.15)))
   volume.current=el.volume;setHint('音量 '+Math.round(el.volume*100)+'%')
  }
 },[card])
 const props={ref,src:card.media_url,preload:'auto',onPlay:()=>{playState(true);setHint('');act('PLAYING',{enabled:true})},onPause:()=>{playState(false);act('PLAYING',{enabled:false})},onEnded:()=>{playState(false);act('PLAYING',{enabled:false})},onError:()=>setHint('没能打开这段节目，请换一段。')}
 return <div className="media-card">{isVideo?<video {...props} playsInline aria-label={item.title}/>:<audio {...props}/>}
 <div className="program-title"><Icon name={isVideo?'tv':item.category==='song'?'music':'book'} size={29}/><div><b>{item.title}</b><small>{item.credit}</small>{item.source&&<a className="credit-link" target="_blank" rel="noreferrer" href={item.source}>录音出处 ↗</a>}</div></div>
 <div className="play-controls"><button onClick={()=>playing?ref.current.pause():play()}><Icon name={playing?'pause':'play'}/>{playing?'暂停':'播放'}</button><button onClick={()=>act('MEDIA_NEXT',{category:item.category,after:item.id})}><Icon name="next"/>换一个</button><button onClick={()=>{volume.current=Math.min(1,ref.current.volume+.15);ref.current.volume=volume.current;setHint('音量 '+Math.round(volume.current*100)+'%')}}><Icon name="speaker"/>声音大点</button></div><button className="return" onClick={()=>act('CATALOG',{category:item.category})}>选其他曲目</button>{hint&&<p role="status">{hint}</p>}</div>
}
