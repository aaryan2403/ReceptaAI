import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// Gemini Live prototype: PCM/protocol helpers (browser side) and token minting (server side), without network.
const load = async entry => {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const p = await load('src/lib/geminiLive/protocol.ts')
const g = await load('netlify/lib/geminiLive.ts')

test('PCM is little-endian 16-bit and survives base64 round trips', () => {
  const pcm = Int16Array.from([0, 1, -1, 32767, -32768, 258])
  const bytes = p.int16ToBytes(pcm)
  assert.deepEqual([...bytes.slice(10)], [2, 1]) // 258 = 0x0102, low byte first
  assert.deepEqual([...p.bytesToInt16(p.base64ToBytes(p.bytesToBase64(bytes)))], [...pcm])
})

test('float to int16 clips and scales', () => {
  assert.deepEqual([...p.floatToInt16(Float32Array.from([0, 1, -1, 2, -2, 0.5]))], [0, 32767, -32768, 32767, -32768, 16383])
})

test('resampler turns 48 kHz into 16 kHz across chunk boundaries and keeps the pitch', () => {
  const r = new p.Resampler(48000, 16000)
  const freq = 440
  const input = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(2 * Math.PI * freq * i / 48000))
  const out = []
  for (let i = 0; i < input.length; i += 128) out.push(...r.process(input.subarray(i, i + 128))) // worklet-sized chunks
  assert.ok(Math.abs(out.length - 16000) <= 2, `got ${out.length} samples`)
  // Every output sample should match the sine at its own timestamp (no drift, no glitches at chunk edges).
  const worst = out.reduce((max, v, i) => Math.max(max, Math.abs(v - Math.sin(2 * Math.PI * freq * i / 16000))), 0)
  assert.ok(worst < 0.02, `max error ${worst}`)
})

test('resampler handles 44.1 kHz (common on iPhone) without drift', () => {
  const r = new p.Resampler(44100, 16000)
  let total = 0
  for (let i = 0; i < 100; i++) total += r.process(new Float32Array(441)).length
  assert.ok(Math.abs(total - 16000) <= 2, `got ${total}`)
})

test('audio and text messages match the Live API wire format', () => {
  const audio = JSON.parse(p.audioMessage(Int16Array.from([1, 2])))
  assert.equal(audio.realtimeInput.audio.mimeType, 'audio/pcm;rate=16000')
  assert.equal(audio.realtimeInput.audio.data, Buffer.from([1, 0, 2, 0]).toString('base64'))
  assert.deepEqual(JSON.parse(p.textMessage('hi')), { realtimeInput: { text: 'hi' } })
})

test('server messages become ordered events', () => {
  const pcm = Buffer.from(new Int16Array([100, -100]).buffer).toString('base64')
  const events = p.parseServerMessage(JSON.stringify({
    serverContent: {
      inputTranscription: { text: 'leak' },
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }] },
      outputTranscription: { text: 'Sure' },
      turnComplete: true,
    },
    usageMetadata: { totalTokenCount: 42 },
  }))
  assert.deepEqual(events.map(e => e.type), ['inputTranscript', 'audio', 'outputTranscript', 'turnComplete', 'usage'])
  assert.deepEqual([...events[1].pcm], [100, -100])
  assert.deepEqual(p.parseServerMessage('{"setupComplete":{}}'), [{ type: 'setupComplete' }])
  assert.deepEqual(p.parseServerMessage('{"serverContent":{"interrupted":true}}'), [{ type: 'interrupted' }])
  assert.equal(p.parseServerMessage('not json')[0].type, 'error')
})

test('close reasons are explained in plain language', () => {
  assert.match(p.describeClose(1011, 'RESOURCE_EXHAUSTED: quota exceeded'), /free Gemini quota/)
  assert.match(p.describeClose(1008, 'Invalid access token'), /token/)
  assert.match(p.describeClose(1006, ''), /dropped/)
})

test('token request is single-use, short-lived and locks model, voice and prompt', () => {
  const now = new Date('2026-12-09T12:00:00Z')
  const req = g.buildTokenRequest({ model: 'gemini-3.8-live', voice: 'Kore', now })
  assert.equal(req.uses, 1)
  assert.equal(req.newSessionExpireTime, '2026-12-09T12:01:00.000Z')
  assert.equal(req.expireTime, '2026-12-09T12:04:00.000Z')
  const setup = req.bidiGenerateContentSetup
  assert.equal(setup.model, 'models/gemini-3.8-live')
  assert.deepEqual(setup.generationConfig.responseModalities, ['AUDIO'])
  assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Kore')
  assert.match(setup.systemInstruction.parts[0].text, /fictional/)
})

test('only allow-listed models and voices are accepted', () => {
  assert.deepEqual(g.parseTokenOptions({}), { model: 'gemini-3.8-live', voice: 'Puck' })
  assert.ok('error' in g.parseTokenOptions({ model: 'gemini-3.1-pro-preview' }))
  assert.ok('error' in g.parseTokenOptions({ voice: '../../x' }))
})

test('mintLiveToken sends the key only to Google and never returns it', async () => {
  let call
  const fakeFetch = async (url, init) => { call = { url, init }; return new Response(JSON.stringify({ name: 'auth_tokens/abc' }), { status: 200 }) }
  const result = await g.mintLiveToken('secret-key', { model: 'gemini-3.8-live', voice: 'Puck' }, fakeFetch)
  assert.equal(call.url, 'https://generativelanguage.googleapis.com/v1beta/auth_tokens')
  assert.equal(call.init.headers['x-goog-api-key'], 'secret-key')
  assert.equal(result.ok, true)
  assert.equal(result.token, 'auth_tokens/abc')
  assert.match(result.endpoint, /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.*BidiGenerateContentConstrained$/)
  assert.ok(!JSON.stringify(result).includes('secret-key'))
})

test('quota and API errors become clear messages', async () => {
  const reply = (status, body) => async () => new Response(JSON.stringify(body), { status })
  const quota = await g.mintLiveToken('k', { model: 'gemini-3.8-live', voice: 'Puck' }, reply(429, { error: { status: 'RESOURCE_EXHAUSTED' } }))
  assert.deepEqual([quota.ok, quota.status], [false, 429])
  assert.match(quota.message, /free Gemini quota/)
  const bad = await g.mintLiveToken('k', { model: 'gemini-3.8-live', voice: 'Puck' }, reply(400, { error: { status: 'INVALID_ARGUMENT' } }))
  assert.deepEqual([bad.ok, bad.status], [false, 502])
  assert.match(bad.message, /INVALID_ARGUMENT/)
})
