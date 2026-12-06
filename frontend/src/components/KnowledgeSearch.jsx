import React, {useEffect, useRef, useState} from 'react'
import './knowledge-search.css'
import {publicDemo,readDemoHealth,searchDemo} from '../publicDemo'

const sourceNames = {local: '本地资料', zhihu: '知乎站内', web: '全网资料'}
const errors = {
  not_configured: '在线搜索尚未配置，请先试用本地资料。',
  auth: '知乎开放平台未授权此搜索，请检查凭证和接口权限。',
  limited: '知乎搜索暂时达到调用限制，请稍后再试。',
  unavailable: '暂时连不上这个来源，请稍后再试。',
}

function SearchResults({result}) {
  const maximum = Math.max(1, ...result.groups.map(group => group.items.length))

  return <>
    <section className="knowledge-overview" aria-label="按来源统计搜索结果">
      <h2>“{result.query}”的搜索结果</h2>
      <ul>
        {result.groups.map(({source, status, items}) => <li key={source}>
          <span>{sourceNames[source]}</span>
          {status === 'ok' ? <>
            <meter aria-label={`${sourceNames[source]}结果数`} min={0} max={maximum} value={items.length} data-source={source} />
            <strong>{items.length} 条</strong>
          </> : <span className="knowledge-unavailable">暂不可用</span>}
        </li>)}
      </ul>
    </section>
    {result.groups.map(({source, status, items, message}) => <section className="knowledge-group" key={source}>
      <h2>{sourceNames[source]}</h2>
      {status !== 'ok' && <p>{message || errors[status]}</p>}
      {status === 'ok' && items.length === 0 && <p>没有找到相关资料，换个词再试试。</p>}
      {items.length > 0 && <ul className="knowledge-cards">
        {items.map((item, index) => <li key={`${item.url}-${index}`} data-source={source}>
          <h3><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a></h3>
          <p className="knowledge-credit">{item.author}{item.domain && item.domain !== item.author && ` · ${item.domain}`}</p>
          {item.summary && <p>{item.summary}</p>}
        </li>)}
      </ul>}
    </section>)}
  </>
}

export default function KnowledgeSearch() {
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('local')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const searchRequest = useRef(null)

  useEffect(() => {
    const statusRequest = new AbortController()
    const status = publicDemo ? readDemoHealth(statusRequest.signal)
      : fetch('/api/knowledge/status', {signal: statusRequest.signal}).then(response => response.ok ? response.json() : null)
    status.then(value => setReady(Boolean(publicDemo ? value?.searchReady : value?.online_configured)))
      .catch(() => {})
    return () => {
      statusRequest.abort()
      searchRequest.current?.abort()
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    const keyword = query.trim()
    if (!keyword || searchRequest.current) return

    const request = new AbortController()
    searchRequest.current = request
    setLoading(true)
    setError('')
    setResult(null)
    try {
      if (publicDemo) {
        const groups = await searchDemo(keyword, scope, request.signal)
        setResult({query: keyword, groups})
        return
      }
      const response = await fetch('/api/knowledge/search', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: keyword, scope}),
        signal: request.signal,
      })
      if (!response.ok) throw new Error('Search failed')
      const {groups} = await response.json()
      setResult({query: keyword, groups})
    } catch (error) {
      if (!request.signal.aborted) setError(publicDemo ? error.message : '搜索暂时无法使用，请稍后再试。')
    } finally {
      searchRequest.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  return <section className="knowledge-page" aria-labelledby="knowledge-title">
    <h1 id="knowledge-title">查资料</h1>
    <form className="knowledge-form" onSubmit={submit}>
      <label htmlFor="knowledge-query">您想查什么？</label>
      <div className="knowledge-input">
        <input id="knowledge-query" type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="试试月相、回声" maxLength={100} required />
        <button type="submit" disabled={!query.trim() || loading}>{loading ? '查找中…' : '查一查'}</button>
      </div>
      <label className="knowledge-source">从哪里找
        <select value={scope} onChange={event => setScope(event.target.value)} disabled={loading}>
          <option value="local">本地资料</option>
          <option value="zhihu" disabled={!ready}>知乎站内</option>
          <option value="web" disabled={!ready}>全网资料</option>
          <option value="both" disabled={!ready}>知乎和全网一起查</option>
        </select>
      </label>
      {!ready && <p>在线搜索尚未启用，可先试试本地资料。</p>}
      {scope !== 'local' && <p>点击「查一查」会把这次输入的关键词发送给知乎开放平台。</p>}
    </form>
    <p className="knowledge-status" role="status">{loading ? '正在查找资料…' : error || (result && '搜索完成。')}</p>
    {result && <SearchResults result={result} />}
  </section>
}
