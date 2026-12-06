import {copyFile, mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {build} from 'vite'

const root = fileURLToPath(new URL('./', import.meta.url))
const destination = new URL('../docs/review-demo/', import.meta.url)
await build({root, mode: 'public-demo', build: {outDir: fileURLToPath(destination), emptyOutDir: true}})
await mkdir(new URL('kanshan/', destination), {recursive: true})
for (const name of ['hello', 'listen', 'work', 'music']) {
  await copyFile(new URL(`./public/kanshan/${name}.gif`, import.meta.url),
    new URL(`kanshan/${name}.gif`, destination))
}
