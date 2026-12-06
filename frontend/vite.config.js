import {defineConfig} from 'vite'
export default defineConfig(({mode})=>({
  base: mode==='public-demo' ? '/review-demo/' : '/',
  publicDir: mode==='public-demo' ? false : 'public',
  server:{host:'127.0.0.1',proxy:{'/api':'http://127.0.0.1:8765','/ws':{target:'ws://127.0.0.1:8765',ws:true}}},
}))
