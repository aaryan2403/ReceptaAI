// Renders a scenario to a 1080x1920 MP4 (Reels / TikTok / Shorts) with burned-in captions.
// Usage: node render.mjs scenarios/<id>.json [--fps 30] [--preview 12.5]   (preview writes one PNG at that second)
import { readFileSync, mkdirSync, renameSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const file = args[0]
const fps = +(args[args.indexOf('--fps') + 1] || 30) || 30
const previewAt = args.includes('--preview') ? +args[args.indexOf('--preview') + 1] : null
const SHORT = args.includes('--short')
const S = JSON.parse(readFileSync(file, 'utf8'))
const timing = JSON.parse(readFileSync(join(here, 'build', 'audio', `${S.id}.timing.json`), 'utf8'))
const SPEED = S.speed || 1.07

// Timeline (seconds)
const T = {}
T.hook = [0, 3.4]
T.ringFor = 2.6
T.missed = SHORT ? [-10, -9] : [3.4, 8.2]
// --short: skip the missed-call scene and keep only the first two lines of the call (~20 s total).
const keep = SHORT ? Math.min(2, timing.starts.length) : timing.starts.length
const rawDur = SHORT && keep < timing.starts.length ? timing.starts[keep] - 0.1 : timing.duration
if (SHORT) S.dialog = S.dialog.slice(0, keep)
T.dialogStart = (SHORT ? T.hook[1] : T.missed[1]) + 1.3
T.dialogDur = rawDur / SPEED
T.starts = timing.starts.slice(0, keep).map(s => s / SPEED)
T.answer = [SHORT ? T.hook[1] : T.missed[1], T.dialogStart + T.dialogDur + 0.7]
T.summary = [T.answer[1], T.answer[1] + 4.2]
T.cta = [T.summary[1], T.summary[1] + 4.8]
const total = T.cta[1]

const outDir = join(here, '..', 'assets', 'video'); mkdirSync(outDir, { recursive: true })
const out = join(outDir, `${S.id}${SHORT ? '-short' : ''}.mp4`)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 })
await page.goto(pathToFileURL(join(here, 'scene.html')).href)
await page.evaluate(([s, t]) => window.setup(s, t), [S, T])
await page.evaluate(() => document.fonts.ready)

if (previewAt != null) {
  await page.evaluate(t => window.setTime(t), previewAt)
  const png = join(here, 'build', `${S.id}@${previewAt}.png`)
  await page.screenshot({ path: png }); console.log(png); await browser.close(); process.exit(0)
}

// Audio: ring tone (synthesized) while the phone rings, one ring before pickup, then the call.
const wav = join(here, 'build', 'audio', `${S.id}.wav`)
const ring = (start, dur) => `aevalsrc='0.12*(sin(2*PI*440*t)+sin(2*PI*480*t))*lt(mod(t\\,2)\\,1.2)':s=48000:d=${dur},adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)}`
const filter = [
  SHORT ? `anullsrc=r=48000:cl=mono,atrim=0:0.1[r1]` : `${ring(T.missed[0] + 0.1, T.ringFor)}[r1]`,
  `${ring(T.answer[0] + 0.15, 1.0)}[r2]`,
  `[1:a]atrim=0:${rawDur.toFixed(3)},afade=t=out:st=${Math.max(0, rawDur - 0.25).toFixed(3)}:d=0.25,aresample=48000,atempo=${SPEED},adelay=${Math.round(T.dialogStart * 1000)}|${Math.round(T.dialogStart * 1000)},volume=1.6[d]`,
  `[r1][r2][d]amix=inputs=3:normalize=0,apad,atrim=0:${total.toFixed(3)},alimiter=limit=0.95[a]`,
].join(';')

const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
  '-i', wav, '-filter_complex', filter, '-map', '0:v', '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', String(fps),
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', '-f', 'mp4', out + '.part'], { stdio: ['pipe', 'inherit', 'inherit'] })

const frames = Math.ceil(total * fps)
const t0 = Date.now()
for (let i = 0; i < frames; i++) {
  await page.evaluate(t => window.setTime(t), i / fps)
  const buf = await page.screenshot({ type: 'jpeg', quality: 90 })
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
  if (i % 150 === 0) process.stdout.write(`\r${S.id}: frame ${i}/${frames}`)
}
ff.stdin.end()
await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))))
await browser.close()
renameSync(out + '.part', out)
const size = (execFileSync('du', ['-h', out], { encoding: 'utf8' }).split('\t')[0])
console.log(`\r${S.id}: ${total.toFixed(1)}s, ${frames} frames, ${size}, ${((Date.now() - t0) / 1000).toFixed(0)}s render → ${out}`)
