// Real Gemini Live check for the private prototype: free tier, token minting, reply speed and a voice sample.
// Run from any normal network (Node 22+):  GEMINI_API_KEY=... node scripts/gemini-live-check.mjs [model] [voice]
// Writes gemini-live-sample-<voice>.wav so you can listen to the voice. Never prints the key.
import { writeFile } from 'node:fs/promises'

const KEY = process.env.GEMINI_API_KEY?.trim()
const MODEL = process.argv[2] || 'gemini-3.8-live'
const VOICE = process.argv[3] || 'Puck'
const API = 'https://generativelanguage.googleapis.com'
if (!KEY) { console.error('Set GEMINI_API_KEY first.'); process.exit(1) }
const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }

// 1. Free tier, at zero cost: a request to a paid-only model that Google rejects before any tokens are processed.
//    On the free tier the rejection names a "free_tier" quota with limit 0; with billing on, nothing here is spent
//    either, but the script stops so a paid key is never used for the live test.
const probe = await fetch(`${API}/v1beta/models/gemini-3.1-pro-preview:generateContent`, {
  method: 'POST', headers, body: JSON.stringify({ contents: [{ role: 'user', parts: [] }] }),
})
const probeText = await probe.text()
if (!(probe.status === 429 && /free_tier/.test(probeText))) {
  console.error(`Stopped: could not confirm this key is on the Free Tier (HTTP ${probe.status}). No Live session was opened.`)
  process.exit(2)
}
console.log('✓ Key is valid and on the Free Tier (paid-only models are blocked, so nothing can be billed).')

// 2. Single-use ephemeral token, as the Netlify function does.
const t0 = performance.now()
const at = s => new Date(Date.now() + s * 1000).toISOString()
const tokenRes = await fetch(`${API}/v1beta/auth_tokens`, {
  method: 'POST', headers,
  body: JSON.stringify({ uses: 1, newSessionExpireTime: at(60), expireTime: at(240), bidiGenerateContentSetup: {
    model: `models/${MODEL}`,
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
    systemInstruction: { parts: [{ text: 'You are a friendly receptionist for Maple Ridge Plumbing, a fictional plumber in Toronto. Hours: weekdays 8 to 6. Answer in one or two short sentences.' }] },
    outputAudioTranscription: {},
  } }),
})
const token = (await tokenRes.json()).name
if (!token) { console.error(`Token request failed (HTTP ${tokenRes.status}).`); process.exit(3) }
console.log(`✓ Ephemeral token minted in ${Math.round(performance.now() - t0)} ms (single use, locked to ${MODEL} / ${VOICE}).`)

// 3. Live session over WebSocket with the token, exactly as the browser connects.
const prompts = ['Hi, are you open on Saturday?', 'My kitchen sink is leaking, can someone come tomorrow morning?', 'Thanks, bye.']
const pcm = []
const results = []
await new Promise((resolve, reject) => {
  const ws = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`)
  const opened = performance.now()
  let sentAt = 0, first = 0, transcript = '', turn = 0
  const next = () => {
    if (turn >= prompts.length) { ws.close(1000); return }
    transcript = ''; first = 0; sentAt = performance.now()
    ws.send(JSON.stringify({ realtimeInput: { text: prompts[turn] } }))
  }
  const timeout = setTimeout(() => { ws.close(); reject(new Error('No reply within 60 s.')) }, 60000)
  ws.onmessage = async event => {
    const msg = JSON.parse(typeof event.data === 'string' ? event.data : await event.data.text())
    if (msg.setupComplete) { console.log(`✓ Live session ready in ${Math.round(performance.now() - opened)} ms.`); next(); return }
    const content = msg.serverContent
    for (const part of content?.modelTurn?.parts ?? []) {
      if (!part.inlineData?.data) continue
      if (!first) first = performance.now()
      pcm.push(Buffer.from(part.inlineData.data, 'base64'))
    }
    if (content?.outputTranscription?.text) transcript += content.outputTranscription.text
    if (content?.turnComplete) {
      results.push({ caller: prompts[turn], firstAudioMs: Math.round(first - sentAt), totalMs: Math.round(performance.now() - sentAt), agent: transcript.trim() })
      turn++; next()
    }
  }
  ws.onclose = event => { clearTimeout(timeout); event.code === 1000 ? resolve() : reject(new Error(`Closed ${event.code}: ${event.reason}`)) }
  ws.onerror = () => {}
  ws.onopen = () => ws.send(JSON.stringify({ setup: { model: `models/${MODEL}` } }))
})

for (const r of results) console.log(`\nCaller: ${r.caller}\nAgent:  ${r.agent}\nFirst audio after ${r.firstAudioMs} ms (turn finished in ${r.totalMs} ms)`)
const firsts = results.map(r => r.firstAudioMs).sort((a, b) => a - b)
console.log(`\nMedian time to first audio: ${firsts[Math.floor(firsts.length / 2)]} ms (text in; spoken input adds Gemini's end-of-speech detection).`)

// 4. Voice sample: 24 kHz mono 16-bit WAV.
const data = Buffer.concat(pcm)
const wav = Buffer.alloc(44)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + data.length, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28)
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(data.length, 40)
const file = `gemini-live-sample-${VOICE}.wav`
await writeFile(file, Buffer.concat([wav, data]))
console.log(`✓ Saved ${(data.length / 48000).toFixed(1)} s of agent audio to ${file}. Listen to judge voice quality.`)
