import React, {useEffect, useRef, useState} from 'react'
import {accessories, colors, defaultAppearance, hats, mascot, parseAppearance} from '../../../docs/room/appearance.js'
import './appearance-editor.css'

const storageKey = 'kanshan.appearance'
const maxUpload = 8 * 1024 * 1024
const acceptedTypes = ['image/png', 'image/jpeg', 'image/webp']

export function readAppearance() {
  try { return parseAppearance(localStorage.getItem(storageKey)) } catch { return defaultAppearance }
}

async function preparePortrait(file) {
  if (!acceptedTypes.includes(file.type) || file.size > maxUpload) {
    throw new Error('请选择不超过 8 MB 的 PNG、JPG 或 WebP 图片。')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const ratio = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', .9)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function FittingPreview({appearance}) {
  const {portrait, color, hat, accessory} = appearance
  const [red, green, blue] = colors[color].tint
  return <svg className="appearance-preview" viewBox="0 -36 320 356" role="img" aria-label={portrait ? '上传的形象预览' : '刘看山装扮预览'}>
    {portrait ? <image href={portrait} x="52" y="18" width="216" height="291" preserveAspectRatio="xMidYMax meet"/> : <>
      <defs><filter id="appearance-preview-tint" colorInterpolationFilters="sRGB"><feComponentTransfer>
        <feFuncR type="linear" slope={red}/><feFuncG type="linear" slope={green}/><feFuncB type="linear" slope={blue}/>
      </feComponentTransfer></filter></defs>
      <image href={mascot} width="320" height="320" filter={color === 'original' ? undefined : 'url(#appearance-preview-tint)'}/>
      {[accessories[accessory], hats[hat]].map(item => item.src &&
        <image key={item.src} href={item.src} x={item.x} y={item.y} width={item.size} height={item.size}/>)}
    </>}
  </svg>
}

function ChoiceGroup({label, choices, value, select}) {
  return <fieldset className="appearance-options"><legend>{label}</legend>
    <div>{Object.entries(choices).map(([key, item]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => select(key)}>
      {item.src && <img src={item.src} width="23" height="23" alt=""/>}
      {item.swatch && <span className="appearance-swatch" style={{backgroundColor:item.swatch}} aria-hidden="true"/>}
      {item.label}
    </button>)}</div>
  </fieldset>
}

export default function AppearanceEditor({appearance, onSave, onCancel}) {
  const dialog = useRef(null)
  const [draft, setDraft] = useState(appearance)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const panel = dialog.current
    panel.showModal()
    return () => panel.close()
  }, [])

  async function upload(event) {
    const [file] = event.currentTarget.files
    event.currentTarget.value = ''
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const portrait = await preparePortrait(file)
      setDraft(previous => ({...previous, portrait}))
    } catch (failure) {
      setError(failure.name === 'EncodingError' ? '这张图片无法打开，请换一张。' : failure.message)
    } finally {
      setUploading(false)
    }
  }

  function setChoice(part, value) {
    setDraft(previous => ({...previous, [part]: value}))
    setError('')
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft))
    } catch {
      setError('浏览器无法保存装扮，请检查本地存储设置。')
      return
    }
    onSave(draft)
  }

  return <dialog className="appearance-editor" ref={dialog} aria-labelledby="appearance-title"
    onCancel={event => { event.preventDefault(); onCancel() }}>
    <header>
      <h2 id="appearance-title">给看山换个造型</h2>
      <button type="button" onClick={onCancel} aria-label="关闭装扮">×</button>
    </header>
    <div className="appearance-workspace">
      <div className="appearance-fitting"><FittingPreview appearance={draft}/></div>
      <div className="appearance-controls">
        <div className="appearance-source">
          <label className="appearance-upload">
            <input type="file" aria-label="上传形象图片" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={upload}/>
            <span>{uploading ? '正在读取…' : draft.portrait ? '更换图片' : '上传形象图片'}</span>
          </label>
          {draft.portrait && <button type="button" disabled={uploading} onClick={() => setChoice('portrait', '')}>使用刘看山</button>}
        </div>
        <p className="appearance-hint">PNG、JPG 或 WebP，最大 8 MB。图片仅保存在当前浏览器。</p>
        {!draft.portrait && <>
          <ChoiceGroup label="颜色" choices={colors} value={draft.color} select={value => setChoice('color', value)}/>
          <ChoiceGroup label="帽子" choices={hats} value={draft.hat} select={value => setChoice('hat', value)}/>
          <ChoiceGroup label="首饰" choices={accessories} value={draft.accessory} select={value => setChoice('accessory', value)}/>
        </>}
        {error && <p className="appearance-error" role="alert">{error}</p>}
      </div>
    </div>
    <footer>
      <small>装扮图案 © Twitter, Inc. 和贡献者。<a href="https://github.com/twitter/twemoji/tree/v14.0.2" target="_blank" rel="noreferrer">Twemoji</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
      <div>
        <button type="button" disabled={uploading} onClick={() => { setDraft(defaultAppearance); setError('') }}>恢复默认</button>
        <button type="button" className="appearance-save" disabled={uploading} onClick={save}>保存装扮</button>
      </div>
    </footer>
  </dialog>
}
