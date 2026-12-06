import React,{useState} from 'react'
import Icon from './Icon'

export default function ProgramList({card,act,canImport=true}){
  const [query,setQuery]=useState(card.query||'')
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  async function importFiles(e){
    const files=Array.from(e.target.files||[])
    if(!files.length)return
    e.target.value='';setBusy(true)
    let count=0
    try{
      for(const file of files){
        setStatus('正在加入《'+file.name+'》')
        const resp=await fetch('/api/library/import?name='+encodeURIComponent(file.name),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})
        if(!resp.ok){const detail=await resp.json();throw Error(detail.detail||'文件未能加入')}
        count++
      }
      setStatus('已加入 '+count+' 首，可按文件名点播。')
    }catch(err){setStatus('已加入 '+count+' 首。'+err.message)}
    finally{setBusy(false);setQuery('');act('CATALOG',{category:'song'})}
  }
  const phrase=query.trim().toLowerCase()
  const items=card.items.filter(x=>(x.title+' '+x.credit).toLowerCase().includes(phrase))
  return <div className="program-list">
    <label>找节目<input type="search" aria-label="搜索曲名或演奏者" placeholder="输入曲名或演奏者" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {canImport&&card.category==='song'&&<div className="library-import"><label>添加电脑里的歌<input type="file" multiple accept=".mp3,.m4a,.wav,.ogg,.flac" disabled={busy} onChange={importFiles}/></label>{status&&<span role="status">{status}</span>}</div>}
    {items.length>0?<div className="tracks">{items.map(x=><button key={x.id} onClick={()=>act('PLAY',{category:x.category,id:x.id})}><Icon name="play"/><span><b>{x.title}</b><small>{x.credit}</small></span></button>)}</div>:<p>当前曲库没有这个节目。</p>}
    {phrase&&<div className="outside-search"><a href={'https://y.qq.com/n/ryqq/search?w='+encodeURIComponent(query.trim())} target="_blank" rel="noreferrer">去 QQ 音乐搜「{query.trim()}」 ↗</a><button onClick={()=>setQuery('')}>列出全部</button></div>}
  </div>
}
