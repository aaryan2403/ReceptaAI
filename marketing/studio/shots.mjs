// Captures live-site screenshots for directory listings (1270x760 is the common gallery ratio; saved at 2x).
import { chromium } from 'playwright'
const pages = [['home', '/'], ['pricing', '/pricing'], ['product', '/our-product'], ['experience-centre', '/ai-experience-centre'], ['industries', '/industries']]
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1270, height: 760 }, deviceScaleFactor: 2 })
for (const [name, path] of pages) {
  await p.goto('https://recepta.ca' + path, { waitUntil: 'networkidle' }).catch(() => {})
  await p.waitForTimeout(2500)
  await p.evaluate(() => document.querySelectorAll('[class*=onsent], [class*=cookie]').forEach(e => e.remove()))
  await p.screenshot({ path: `../assets/screenshots/${name}.png` }); console.log(name)
}
await b.close()
