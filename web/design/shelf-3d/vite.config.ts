import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../../', import.meta.url))
const indexPath = new URL('./library-index.json', import.meta.url)
const asset = (path: string) => '/@fs' + encodeURI(project) + path.split('/').map(encodeURIComponent).join('/')

export default defineConfig({
  base: './',
  server: { fs: { allow: [project] } },
  plugins: [{
    name: 'local-shelf-index',
    apply: 'serve',
    transformIndexHtml(html) {
      const index = JSON.parse(readFileSync(indexPath, 'utf8'))
      for (const work of index.works) {
        work.cover = asset(work.cover)
        if (work.novel) {
          if (work.novel.epub) work.novel.epub = asset(work.novel.epub)
          work.novel.text = asset(work.novel.text)
        }
        for (const volume of work.volumes) volume.cover = asset(volume.cover)
        for (const chapter of work.chapters) chapter.pages = chapter.pages.map(asset)
      }
      return html.replace('{"works":null}', () => JSON.stringify(index).replaceAll('<', '\\u003c'))
    },
  }],
  build: { assetsInlineLimit: 0, rollupOptions: { output: { inlineDynamicImports: true } } },
})
