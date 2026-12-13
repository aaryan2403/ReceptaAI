// Renders every static ad in ads.html at 1080x1350 (IG/FB feed) and 1080x1080 (LinkedIn/FB square).
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '..', 'assets', 'static'); mkdirSync(out, { recursive: true })
const names = ['ladder', 'voicemail', 'talk', 'summary', 'industries', 'canada']
const b = await chromium.launch()
for (const [suffix, h] of [['4x5', 675], ['1x1', 540]]) {
  const p = await b.newPage({ viewport: { width: 540, height: h }, deviceScaleFactor: 2 })
  for (const n of names) {
    await p.goto(pathToFileURL(join(here, 'ads.html')).href + `?ad=${n}&h=${h}`)
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150)
    await p.screenshot({ path: join(out, `${n}-${suffix}.png`) })
  }
}
await b.close(); console.log('ok')
