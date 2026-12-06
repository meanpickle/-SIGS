import {useRef,useEffect,useState,useCallback} from 'react'
export default function useWebSocket(role,onPacket,enabled=true){
 const socket=useRef(null),callback=useRef(onPacket)
 const [online,setOnline]=useState(false)
 callback.current=onPacket
 useEffect(()=>{
  if(!enabled)return
  let stopped=false,timer,delay=350
  function connect(){
   const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws/'+role)
   socket.current=ws
   ws.onopen=()=>{delay=350;setOnline(true)}
   ws.onmessage=e=>{try{callback.current(JSON.parse(e.data))}catch(err){console.error(err)}}
   ws.onclose=()=>{if(stopped)return;setOnline(false);timer=setTimeout(connect,delay);delay=Math.min(delay*2,4000)}
  }
  connect()
  return ()=>{stopped=true;clearTimeout(timer);socket.current?.close()}
 },[role,enabled])
 const send=useCallback(p=>{if(socket.current?.readyState!==WebSocket.OPEN)return false;socket.current.send(JSON.stringify(p));return true},[])
 return {online,send}
}
