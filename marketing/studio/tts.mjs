// Generates the two-voice call audio for a scenario with Gemini TTS (free tier key, injected by the
// environment proxy or GEMINI_API_KEY), then finds where each line starts using ffmpeg silencedetect.
// Usage: node tts.mjs scenarios/<id>.json [--force]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { dirname, join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.argv[2]
const force = process.argv.includes('--force')
const s = JSON.parse(readFileSync(file, 'utf8'))
const outDir = join(here, 'build', 'audio'); mkdirSync(outDir, { recursive: true })
const wav = join(outDir, `${s.id}.wav`)
const timingFile = join(outDir, `${s.id}.timing.json`)
const voices = { Caller: 'Puck', Recepta: 'Kore', ...(s.voices || {}) }
const MODEL = process.env.TTS_MODEL || 'gemini-2.5-flash-preview-tts'

async function ttsDialog() {
  const transcript = s.dialog.map(l => `${l.speaker}: ${l.text}`).join('\n')
  const body = {
    contents: [{ parts: [{ text: `Read this phone call naturally, like a real call. ${s.ttsStyle || 'The caller sounds a bit stressed; Recepta, the receptionist, is warm, calm and professional.'} Leave a short natural pause between speakers.\n\n${transcript}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: Object.entries(voices).map(([speaker, voiceName]) => ({ speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName } } })) } },
    },
  }
  return callTts(body)
}

function ttsLine(line) {
  const style = line.speaker === 'Recepta'
    ? (s.recepStyle || 'Say this as a warm, calm, professional phone receptionist')
    : (s.callerStyle || 'Say this as a real person on the phone, a little stressed, natural and conversational')
  return callTts({
    contents: [{ parts: [{ text: `${style}: ${line.text}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voices[line.speaker] } } } },
  })
}

// Free tier: about 10 requests/day per TTS model, so rotate models when one reports its daily limit.
const MODELS = process.env.TTS_MODEL ? [process.env.TTS_MODEL] : ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-pro-preview-tts']
async function callTts(body) {
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY || 'proxy-injected' }
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers, body: JSON.stringify(body) })
      const j = await r.json()
      const part = j?.candidates?.[0]?.content?.parts?.find(p => p.inlineData)
      if (part) { console.error(`TTS ok via ${model}`); return Buffer.from(part.inlineData.data, 'base64') }
      const msg = JSON.stringify(j)
      console.error(`TTS ${model} attempt ${attempt} failed: ${r.status} ${msg.slice(0, 160)}`)
      if (r.status === 429 && /per day|PerDay/.test(msg)) break // daily quota: next model
      await new Promise(res => setTimeout(res, r.status === 429 ? 25000 : 3000))
    }
  }
  throw new Error('TTS failed on every model (daily free quota likely used up; retry tomorrow)')
}

function lineStarts(total) {
  const r = require_spawn()
  const starts = [...r.matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1])
  const ends = [...r.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1])
  const gaps = starts.map((st, i) => ({ st, en: ends[i] ?? total })).filter(g => g.st > 0.3 && g.en < total - 0.1)
  const n = s.dialog.length
  // Expected boundaries from text length (speech rate is roughly constant per character).
  const lens = s.dialog.map(l => l.text.length + 8); const sum = lens.reduce((a, b) => a + b, 0)
  const expected = []; let acc = 0
  for (let i = 0; i < n - 1; i++) { acc += lens[i]; expected.push(acc / sum * total) }
  const prop = { method: 'proportional', starts: [0, ...expected].map(x => +x.toFixed(3)) }
  const m = gaps.length
  if (m < n - 1) return prop
  // DP: assign boundary i to gap j (increasing). Reward long gaps (speaker turns), penalise distance from expected.
  const cost = (i, j) => Math.abs((gaps[j].st + gaps[j].en) / 2 - expected[i]) * 0.6 - Math.min(gaps[j].en - gaps[j].st, 1.2) * 2.5
  const INF = 1e9, D = Array.from({ length: n - 1 }, () => Array(m).fill(INF)), P = Array.from({ length: n - 1 }, () => Array(m).fill(-1))
  for (let j = 0; j < m; j++) D[0][j] = cost(0, j)
  for (let i = 1; i < n - 1; i++) for (let j = i; j < m; j++) { for (let k = i - 1; k < j; k++) { const v = D[i - 1][k] + cost(i, j); if (v < D[i][j]) { D[i][j] = v; P[i][j] = k } } }
  let best = INF, bj = -1
  for (let j = n - 2; j < m; j++) if (D[n - 2][j] < best) { best = D[n - 2][j]; bj = j }
  const pick = []; for (let i = n - 2, j = bj; i >= 0; i--) { pick.unshift(j); j = P[i][j] }
  // Sanity: every line must get at least 45% of its expected duration, otherwise fall back.
  const st = [0, ...pick.map(j => Math.max(0, gaps[j].en - 0.05))]
  const ok = st.every((x, i) => { const end = i + 1 < n ? st[i + 1] : total; return end - x > 0.45 * (lens[i] / sum * total) })
  return ok ? { method: 'silence-dp', starts: st.map(x => +x.toFixed(3)) } : prop
}

function require_spawn() {
  return spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.22', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
}

const pcmIn = f => readFileSync(f).subarray(0, 4).toString() === 'RIFF' ? ['-i', f] : ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', f]
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
const dur = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim()
const GAP = s.gap ?? 0.38
const mode = process.argv.includes('--per-line') ? 'per-line' : 'dialog'

if (force || !existsSync(wav) || (mode === 'per-line' && !existsSync(timingFile))) {
  if (mode === 'per-line') {
    const parts = [], starts = []; let t = 0
    for (const [i, line] of s.dialog.entries()) {
      const raw = join(outDir, `${s.id}.${i}.pcm`), w = join(outDir, `${s.id}.${i}.wav`)
      if (force || !existsSync(w)) { writeFileSync(raw, await ttsLine(line)); execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...pcmIn(raw), '-af', TRIM, w]) }
      starts.push(+t.toFixed(3)); t += dur(w) + GAP; parts.push(w)
    }
    const list = join(outDir, `${s.id}.concat.txt`)
    const sil = join(outDir, 'gap.wav')
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `anullsrc=r=24000:cl=mono`, '-t', String(GAP), sil])
    writeFileSync(list, parts.map((p, i) => `file '${p}'\n` + (i < parts.length - 1 ? `file '${sil}'\n` : '')).join(''))
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'pcm_s16le', wav])
    const total = dur(wav)
    writeFileSync(timingFile, JSON.stringify({ id: s.id, duration: total, method: 'per-line', starts }, null, 1))
    console.log(basename(file), 'per-line', total.toFixed(1) + 's', starts.join(' '))
    process.exit(0)
  }
  const pcm = await ttsDialog()
  const raw = join(outDir, `${s.id}.pcm`); writeFileSync(raw, pcm)
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...pcmIn(raw), '-af', TRIM, wav])
}
if (mode === 'dialog' && existsSync(timingFile) && !force) {
  console.log(basename(file), 'cached')
} else if (mode === 'dialog') {
  const total = dur(wav)
  const t = { id: s.id, duration: total, ...(await llmAlign(total)) }
  writeFileSync(timingFile, JSON.stringify(t, null, 1))
  console.log(basename(file), t.method, total.toFixed(1) + 's', t.starts.join(' '))
} else console.log(basename(file), 'cached')

// Ask a Gemini text model where each known line starts, then snap to the nearest real pause (±0.8 s).
async function llmAlign(total) {
  const lines = s.dialog.map((l, i) => `${i + 1}. ${l.speaker}: ${l.text}`).join('\n')
  const prompt = `This audio is a phone call with exactly these ${s.dialog.length} lines, spoken in order:\n${lines}\n\nFor each line, give the time in seconds (with 2 decimals) when its first word starts. Reply with JSON only: {"starts":[...]}`
  const audio = readFileSync(wav).toString('base64')
  for (const model of ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview']) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY || 'proxy-injected' },
      body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: audio } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    })
    const j = await r.json()
    try {
      const est = JSON.parse(j.candidates[0].content.parts.at(-1).text).starts.map(Number)
      if (est.length !== s.dialog.length || est.some((v, i) => i && v <= est[i - 1])) throw new Error('bad shape')
      const r2 = require_spawn()
      const gapEnds = [...r2.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1])
      const starts = est.map((e, i) => {
        if (i === 0) return 0
        const near = gapEnds.filter(g => Math.abs(g - e) < 0.8).sort((a, b) => Math.abs(a - e) - Math.abs(b - e))[0]
        return +Math.max(0, (near ?? e) - (near ? 0.05 : 0)).toFixed(3)
      })
      return { method: `llm-snap:${model}`, starts }
    } catch (e) { console.error(`align via ${model} failed: ${r.status} ${JSON.stringify(j).slice(0, 160)}`) }
  }
  return lineStarts(total)
}
