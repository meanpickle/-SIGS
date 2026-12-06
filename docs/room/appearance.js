export const mascot = new URL('./kanshan.png', import.meta.url).href
export const defaultAppearance = Object.freeze({color:'original', hat:'none', accessory:'none', portrait:''})

export const colors = {
  original:{label:'原色', swatch:'#f7f3e9', tint:[1, 1, 1]},
  peach:{label:'桃粉', swatch:'#f5bac0', tint:[1, .75, .78]},
  mint:{label:'薄荷绿', swatch:'#addac1', tint:[.70, .92, .79]},
  blue:{label:'晴空蓝', swatch:'#b5d5fa', tint:[.72, .84, 1]},
  lilac:{label:'薰衣草', swatch:'#d8c1f5', tint:[.86, .76, .98]},
}

export const hats = {
  none:{label:'无帽子'},
  topHat:{label:'小礼帽', src:new URL('./costumes/top-hat.png', import.meta.url).href, x:86, y:-26, size:107},
  cap:{label:'棒球帽', src:new URL('./costumes/cap.png', import.meta.url).href, x:92, y:9, size:112},
  crown:{label:'小皇冠', src:new URL('./costumes/crown.png', import.meta.url).href, x:92, y:11, size:103},
}

export const accessories = {
  none:{label:'无首饰'},
  necklace:{label:'珠串项链', src:new URL('./costumes/necklace.png', import.meta.url).href, x:111, y:144, size:94},
  bow:{label:'蝴蝶结', src:new URL('./costumes/bow.png', import.meta.url).href, x:130, y:150, size:66},
  scarf:{label:'暖围巾', src:new URL('./costumes/scarf.png', import.meta.url).href, x:112, y:143, size:105},
}

export function parseAppearance(value) {
  let saved
  try { saved = JSON.parse(value) } catch { return defaultAppearance }
  if (!saved || typeof saved !== 'object') return defaultAppearance
  const {color, hat, accessory, portrait} = saved
  return {
    color: typeof color === 'string' && Object.hasOwn(colors, color) ? color : defaultAppearance.color,
    hat: typeof hat === 'string' && Object.hasOwn(hats, hat) ? hat : defaultAppearance.hat,
    accessory: typeof accessory === 'string' && Object.hasOwn(accessories, accessory) ? accessory : defaultAppearance.accessory,
    portrait: typeof portrait === 'string' && portrait.length < 600000 && /^data:image\/(?:webp|png);base64,[\w+/]+={0,2}$/.test(portrait) ? portrait : '',
  }
}
