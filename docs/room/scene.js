import {accessories, colors, hats, mascot, parseAppearance} from './appearance.js'

const room = new URL('./living-room.jpg', import.meta.url).href
const style = new URL('./scene.css', import.meta.url).href

// Coordinates are relative to the supplied 1024 by 576 living-room illustration.
const stops = {
  walk: {label:'散步', note:'在客厅散步', x:450, y:486},
  read: {label:'看报', note:'坐在沙发上看报', x:690, y:364},
  water:{label:'浇花', note:'给窗边的盆栽浇水', x:360, y:409},
  tea:  {label:'喝茶', note:'坐下喝口热茶', x:790, y:382},
}
const order = ['walk','read','water','tea']
const media = window.matchMedia('(prefers-reduced-motion: reduce)')
const modes = {listen:'正在倾听', work:'正在想一想', music:'正在听节目', speech:'正在朗读'}

class KanshanRoom extends HTMLElement {
  static observedAttributes = ['mode','inactive','gif-base','appearance']

  constructor() {
    super()
    this.attachShadow({mode:'open'})
    this.step = 'walk'
    this.visit = 0
    this.paused = media.matches
    this.here = {x:465,y:484}
    this.timers = []
    this.onVisibility = () => this.sync()
    this.onMotion = () => { this.paused = media.matches; this.sync() }
  }

  connectedCallback() {
    if (!this.shadowRoot.firstChild) this.draw()
    this.observer = new IntersectionObserver(entries => {
      this.visible = entries[0].isIntersecting
      this.sync()
    })
    this.observer.observe(this.shadowRoot.querySelector('.room'))
    document.addEventListener('visibilitychange',this.onVisibility)
    media.addEventListener('change', this.onMotion)
    this.sync()
  }

  disconnectedCallback() {
    this.clear()
    this.observer?.disconnect()
    document.removeEventListener('visibilitychange',this.onVisibility)
    media.removeEventListener('change',this.onMotion)
  }

  attributeChangedCallback(name) {
    if (!this.isConnected || !this.actor) return
    if (name === 'appearance') {
      this.applyAppearance()
      if (!this.hasAttribute('mode')) return
    }
    this.sync()
  }
  clear() { this.timers.forEach(clearTimeout); this.timers=[] }
  later(fn, delay) { this.timers.push(setTimeout(fn,delay)) }

  draw() {
    this.shadowRoot.innerHTML = `<link rel="stylesheet" href="${style}"><div class="room" part="scene">
    <svg class="stage" viewBox="0 0 1024 576" role="img" aria-label="刘看山的客厅">
    <defs>
      <image id="fox" href="${mascot}" width="320" height="320"/>
      <filter id="fur-color" color-interpolation-filters="sRGB">
        <feComponentTransfer><feFuncR type="linear" slope="1"/><feFuncG type="linear" slope="1"/><feFuncB type="linear" slope="1"/></feComponentTransfer>
      </filter>
      <clipPath id="body"><path d="M0 0H320V255H202V261H116V255H0Z"/></clipPath>
      <clipPath id="leftleg"><rect x="120" y="257" width="41" height="63"/></clipPath>
      <clipPath id="rightleg"><rect x="168" y="257" width="54" height="63"/></clipPath>
      <linearGradient id="boot"><stop stop-color="#151514"/><stop offset=".47" stop-color="#393735"/><stop offset="1" stop-color="#0e0e0e"/></linearGradient>
      <g id="leaf"><path d="M-7 0Q-2-7 7-3Q5 3-7 0Z" fill="#839366"/><path d="M-5 0L5-2" stroke="#c4c8a4" stroke-width=".8"/></g>
    </defs>
    <image href="${room}" width="1024" height="576"/>
    <g aria-hidden="true" class="leaves"><g transform="translate(140 80)"><use class="leaf a" href="#leaf"/></g><g transform="translate(300 100)"><use class="leaf b" href="#leaf"/></g><g transform="translate(77 145)"><use class="leaf c" href="#leaf"/></g></g>
    <g class="actor"><g class="facing"><g class="figure" transform="scale(.75) translate(-162 -310)">
      <ellipse class="shadow" cx="162" cy="309" rx="51" ry="7" fill="#4e4033" opacity=".18"/>
      <g class="standing-legs"><use class="leg one" href="#fox" clip-path="url(#leftleg)"/><use class="leg two" href="#fox" clip-path="url(#rightleg)"/></g>
      <g class="seated-legs" fill="url(#boot)" stroke="url(#boot)" stroke-width="13" stroke-linecap="round"><path d="M143 250q3 17 18 17l1 22 12 1"/><path d="M180 249q4 13 21 12l2 20 13 0"/></g>
      <g class="torso"><use class="fur" href="#fox" clip-path="url(#body)"/>
      <image class="uploaded" x="52" y="18" width="216" height="291" preserveAspectRatio="xMidYMax meet"/>
      <image class="costume-accessory"/><image class="costume-hat"/>
      <g class="paper prop" stroke="#665a47" stroke-linejoin="round">
        <path d="m121 192 51 8 55-11-4 65-51 10-55-12Z" fill="#faf1dc" stroke-width="2.5"/><path d="m172 200 .5 63" fill="none"/>
        <path d="m129 208 33 4m-34 6 35 5m-35 2 34 5m-34 3 33 5m20-24 33-6m-33 12 33-5m-33 13 32-5m-32 11 32-6" stroke-width="2" opacity=".7"/>
        <text x="184" y="209" fill="#443d32" stroke="none" font-size="10">晨 报</text>
        <ellipse cx="121" cy="232" rx="7" ry="9" fill="#292724"/><ellipse cx="222" cy="227" rx="7" ry="9" fill="#292724"/>
        <path class="page" d="m222 211-14 42 16-4Z" fill="#dfd6c1"/></g>
      <g class="can prop"><path d="M222 227q-18-35 9-31 15 3 11 23" fill="none" stroke="#476957" stroke-width="5"/>
        <path d="M210 215h35l-1 29q-16 6-33 0Z" fill="#74917c" stroke="#405e4f" stroke-width="2"/>
        <path d="m242 230 24-16 4 3-23 22Z" fill="#819b85" stroke="#405e4f" stroke-width="2"/><path d="m265 210 10 6" stroke="#476957" stroke-width="6" stroke-linecap="round"/>
        <g class="water" stroke="#719ba4" stroke-width="3" stroke-linecap="round"><path d="m275 223 2 5m4 4 2 6m4 5 1 4"/></g></g>
      <g class="cup prop"><path d="M203 202q12 7 24-4" fill="none" stroke="#2b2927" stroke-width="8" stroke-linecap="round"/><path d="M220 184h27l-3 15q-10 8-21 0Z" fill="#fff5df" stroke="#735d44" stroke-width="2"/><path d="M247 186q13-2 7 7-2 4-9 4" fill="none" stroke="#735d44" stroke-width="3"/><g class="steam" stroke="#987f63" stroke-width="2" fill="none"><path d="M228 180q-3-5 1-9m8 8q4-5 0-11"/></g></g>
      </g>
    </g></g><image class="reaction" x="-126" y="-230" width="250" height="250"/></g>
    </svg>
    </div>
    <div class="controls" part="activities" role="group" aria-label="刘看山的动作">${order.map(k=>`<button type="button" data-go="${k}">${stops[k].label}</button>`).join('')}<button type="button" class="auto"></button></div>
    <div class="status" part="status"><i></i><span></span></div>
    <span class="announce" aria-live="polite"></span>`
    this.actor=this.shadowRoot.querySelector('.actor')
    this.applyAppearance()
    this.shadowRoot.querySelector('.controls').addEventListener('click',e=>{
      const button=e.target.closest('button')
      if(!button)return
      if(button.dataset.go) this.go(button.dataset.go,true)
      else {this.paused=!this.paused;this.sync()}
    })
  }

  applyAppearance() {
    const {color, hat, accessory, portrait} = parseAppearance(this.getAttribute('appearance'))
    this.customized = Boolean(portrait || color !== 'original' || hat !== 'none' || accessory !== 'none')
    this.toggleAttribute('data-uploaded', Boolean(portrait))
    this.toggleAttribute('data-tinted', color !== 'original')
    const q = selector => this.shadowRoot.querySelector(selector)
    const image = q('.uploaded')
    if (portrait) image.setAttribute('href', portrait)
    else image.removeAttribute('href')
    const tint = colors[color].tint
    for (const [index, channel] of ['R', 'G', 'B'].entries()) q(`feFunc${channel}`).setAttribute('slope', tint[index])
    for (const [selector, item] of [['.costume-hat', hats[hat]], ['.costume-accessory', accessories[accessory]]]) {
      const layer = q(selector)
      if (!item.src || portrait) {
        layer.removeAttribute('href')
        continue
      }
      layer.setAttribute('href', item.src)
      layer.setAttribute('x', item.x)
      layer.setAttribute('y', item.y)
      layer.setAttribute('width', item.size)
      layer.setAttribute('height', item.size)
    }
  }

  sync() {
    this.clear()
    const q=s=>this.shadowRoot.querySelector(s)
    q('.auto').textContent=this.paused?'开启自动活动':'暂停自动活动'
    this.toggleAttribute('paused',this.paused)
    const mode=this.getAttribute('mode')
    const modeLabel=modes[mode]
    const reacting=Boolean(modeLabel && this.getAttribute('gif-base') && !media.matches && !this.customized)
    this.toggleAttribute('reacting',reacting)
    for(const b of this.shadowRoot.querySelectorAll('[data-go]')) b.disabled=Boolean(modeLabel)
    if(modeLabel) {
      if(reacting) {
        const img=q('.reaction'),src=this.getAttribute('gif-base')+'/'+(mode==='speech'?'hello':mode)+'.gif'
        if(img.getAttribute('href')!==src)img.setAttribute('href',src)
      } else {
        this.actor.dataset.pose='walk'
      }
      q('.status span').textContent=modeLabel
      return
    }
    this.go(this.step,false,true)
  }

  go(action,manual,restore=false) {
    this.clear()
    const root=this.shadowRoot
    const target={...stops[action]}
    if(action==='walk'&&!restore) {
      this.visit++
      target.x=this.visit%2?530:438
      target.y=this.visit%2?474:486
    } else if(action==='walk'&&restore) Object.assign(target,this.here)
    const delta=target.x-this.here.x
    const visible=!document.hidden && this.visible!==false && !this.hasAttribute('inactive')
    const duration=!restore && visible && !media.matches ? Math.max(600,Math.min(2600,Math.abs(delta)*7)):0
    const status=root.querySelector('.status span')
    const modeLabel=modes[this.getAttribute('mode')]
    this.step=action
    this.actor.dataset.pose=duration?'moving':action
    this.actor.style.setProperty('--travel',duration+'ms')
    root.querySelector('.facing').style.setProperty('--face',delta<0?'-1':'1')
    this.actor.style.transform=`translate(${target.x}px,${target.y}px)`
    this.here={x:target.x,y:target.y}
    for(const b of root.querySelectorAll('[data-go]')) b.setAttribute('aria-pressed',String(b.dataset.go===action))
    const settle=()=>{
      this.actor.dataset.pose=action
      root.querySelector('.facing').style.setProperty('--face',action==='water'?'-1':'1')
      status.textContent=modeLabel||target.note
      if(manual)root.querySelector('.announce').textContent=target.note
      if(visible&&!this.paused) this.later(()=>this.go(order[(order.indexOf(action)+1)%order.length],false),manual?14000:8500)
    }
    if(duration){status.textContent=modeLabel||'正在走动';this.later(settle,duration)}else settle()
  }
}
if(!customElements.get('kanshan-room'))customElements.define('kanshan-room',KanshanRoom)
