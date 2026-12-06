import {useRef,useEffect,useState} from 'react'
import {stopSpeech} from '../speech'
export default function useVoice(onText,onStatus,showText){
 const [listening,setListening]=useState(false),[heard,setHeard]=useState('')
 const live=useRef(null),timer=useRef(null),parts=useRef(''),active=useRef(false),cb=useRef({})
 cb.current={onText,onStatus,showText}
 function stop(send=false){
  if(!active.current)return
  active.current=false;clearTimeout(timer.current)
  const r=live.current;live.current=null
  if(r){r.onend=null;r.abort()}
  setListening(false);cb.current.onStatus(false)
  const text=parts.current.trim();parts.current='';setHeard('')
  if(send&&text)cb.current.onText(text)
 }
 function start(){
  if(active.current){stop(true);return}
  const API=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!API){cb.current.showText('这个浏览器没有语音听写，请打字说。');return}
  stopSpeech()
  const rec=new API();rec.lang='zh-CN';rec.continuous=true;rec.interimResults=true
  active.current=true;live.current=rec;parts.current='';let previous=''
  const arm=ms=>{clearTimeout(timer.current);timer.current=setTimeout(()=>stop(true),ms)}
  rec.onresult=e=>{
   let segment='';for(let i=0;i<e.results.length;i++)segment+=e.results[i][0].transcript
   parts.current=previous+segment;setHeard(parts.current);arm(1800)
  }
  rec.onspeechstart=()=>arm(15000)
  rec.onspeechend=()=>arm(1800)
  rec.onend=()=>{if(!active.current)return;previous=parts.current;try{rec.start()}catch{stop(true)}}
  rec.onerror=e=>{if(e.error==='no-speech')return;stop(false);const messages={'not-allowed':'浏览器没有允许听写。请允许这个网站使用麦克风和语音识别，或先打字。','audio-capture':'没有收到麦克风输入，请检查当前录音设备。',network:'浏览器暂时连不上听写服务。您可以打字继续，问答模型在本机运行。','service-not-allowed':'当前浏览器没有开放语音识别服务，可打字继续。','language-not-supported':'当前听写服务不支持中文，可打字继续。'};cb.current.showText(messages[e.error]||'这次听写中断了。您可以再试一次，或打字继续。')}
  try{rec.start();setListening(true);cb.current.onStatus(true);arm(15000)}catch{stop(false);cb.current.showText('无法开始听写，您可以打字说。')}
 }
 useEffect(()=>()=>stop(false),[])
 return {start,stop,listening,heard}
}

