import { useEffect, useRef, useState } from 'react'
import { GeminiLiveSession, prototypeStart } from '../lib/geminiLive/session'
import type { LiveMetrics, LiveStatus, TranscriptLine } from '../lib/geminiLive/session'
import './AdminGeminiLive.css'

// Private prototype (admin only, not linked from any page): Gemini Live speech-to-speech on the free tier.
const MODELS = [
  { id: 'gemini-3.8-live', label: 'Gemini 3.8 Live (recommended)' },
  { id: 'gemini-2.5-flash-native-audio-latest', label: 'Gemini 2.5 Flash native audio' },
  { id: 'gemini-3.1-flash-live-preview', label: 'Gemini 3.1 Flash Live (legacy)' },
]
const VOICES = ['Puck', 'Kore', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr']

type Check = { label: string; ok: boolean; detail: string }

const deviceChecks = (): Check[] => {
  if (typeof window === 'undefined') return []
  const w = window as Window & { webkitAudioContext?: unknown }
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return [
    { label: 'Secure page (HTTPS)', ok: window.isSecureContext, detail: window.isSecureContext ? 'yes' : 'microphone is blocked on plain HTTP' },
    { label: 'Microphone API', ok: typeof navigator.mediaDevices?.getUserMedia === 'function', detail: typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'available' : 'missing' },
    { label: 'Web Audio', ok: !!(window.AudioContext || w.webkitAudioContext), detail: window.AudioContext ? 'AudioContext' : w.webkitAudioContext ? 'webkitAudioContext' : 'missing' },
    { label: 'Audio worklet', ok: typeof AudioWorkletNode !== 'undefined', detail: typeof AudioWorkletNode !== 'undefined' ? 'available' : 'falls back to ScriptProcessor' },
    { label: 'WebSocket', ok: typeof WebSocket !== 'undefined', detail: typeof WebSocket !== 'undefined' ? 'available' : 'missing' },
    { label: 'Device', ok: true, detail: ios ? 'iOS / iPadOS (tap Start to unlock audio; ring/silent switch can mute playback)' : /Android/.test(ua) ? 'Android' : 'Desktop' },
  ]
}

const percentile = (values: number[], p: number) => {
  if (!values.length) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
}

const ms = (value?: number) => value === undefined ? '—' : value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${value} ms`

export default function AdminGeminiLive() {
  const [model, setModel] = useState(MODELS[0].id)
  const [voice, setVoice] = useState(VOICES[0])
  const [status, setStatus] = useState<LiveStatus>('idle')
  const [message, setMessage] = useState('')
  const [transcript, setTranscript] = useState<TranscriptLine[]>([])
  const [metrics, setMetrics] = useState<LiveMetrics>({ replyLatenciesMs: [], audioSecondsReceived: 0 })
  const [level, setLevel] = useState(0)
  const [muted, setMuted] = useState(false)
  const [text, setText] = useState('')
  const [checks] = useState(deviceChecks)
  const session = useRef<GeminiLiveSession | null>(null)

  useEffect(() => {
    document.title = 'Gemini Live prototype · Recepta admin'
    return () => session.current?.stop()
  }, [])

  const start = () => {
    setTranscript([])
    setMessage('')
    setMuted(false)
    setMetrics({ replyLatenciesMs: [], audioSecondsReceived: 0 })
    const live = new GeminiLiveSession({
      onStatus: (next, note) => { setStatus(next); if (note) setMessage(note) },
      onTranscript: setTranscript,
      onMetrics: setMetrics,
      onLevel: setLevel,
    })
    session.current = live
    void live.start(prototypeStart({ model, voice }))
  }

  const active = status === 'connecting' || status === 'live'
  const latencies = metrics.replyLatenciesMs

  return <main className="adminPage">
    <aside className="adminSidebar">
      <div>
        <a href="/" className="adminBrand">
          <img src="/components/logoR.png" alt="Recepta" />
          <div><strong>Recepta</strong><span>ADMIN</span></div>
        </a>
        <nav className="adminNav">
          <a href="/admin" className="adminNavItem">Clients</a>
          <a href="/admin/experience" className="adminNavItem">AI Experience Centre</a>
          <a href="/admin/gemini-live" className="adminNavItem adminNavItem--active" aria-current="page">Gemini Live (private)</a>
        </nav>
      </div>
    </aside>
    <section className="adminMain gemLive">
      <header className="adminHeader">
        <div>
          <span className="adminEyebrow">PRIVATE PROTOTYPE · ADMIN ONLY</span>
          <h1>Gemini Live voice</h1>
          <p>Speech-to-speech with Google Gemini Live on the free tier. Fictional business (Maple Ridge Plumbing),
            60-second cap per session, nothing is stored. Not visible to customers.</p>
        </div>
      </header>

      <div className="gemLive__grid">
        <section className="gemLive__card">
          <h2>Session</h2>
          <label>Model
            <select value={model} onChange={e => setModel(e.target.value)} disabled={active}>
              {MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label>Voice
            <select value={voice} onChange={e => setVoice(e.target.value)} disabled={active}>
              {VOICES.map(v => <option key={v}>{v}</option>)}
            </select>
          </label>
          <div className="gemLive__actions">
            {active
              ? <button className="btn btnOutline" onClick={() => session.current?.stop()}>End call</button>
              : <button className="btn btnPrimary" onClick={start}>Start call</button>}
            <button className="btn btnOutline" disabled={status !== 'live'} onClick={() => { setMuted(!muted); session.current?.setMuted(!muted) }}>
              {muted ? 'Unmute mic' : 'Mute mic'}
            </button>
          </div>
          <p className={`gemLive__status gemLive__status--${status}`} role="status">
            {status === 'idle' ? 'Ready. Use headphones for the cleanest test.' : status === 'connecting' ? 'Connecting…' : status === 'live' ? 'Live: speak normally, interrupt any time.' : message}
          </p>
          <div className="gemLive__meter" aria-label="Microphone level"><span style={{ width: `${Math.min(100, level * 600)}%` }} /></div>
          <form className="gemLive__text" onSubmit={e => { e.preventDefault(); session.current?.sendText(text); setText('') }}>
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Or type a message" disabled={status !== 'live'} />
            <button className="btn btnOutline" disabled={status !== 'live' || !text.trim()}>Send</button>
          </form>
        </section>

        <section className="gemLive__card">
          <h2>Speed</h2>
          <dl className="gemLive__metrics">
            <dt>Token from server</dt><dd>{ms(metrics.tokenMs)}</dd>
            <dt>Connect to Google</dt><dd>{ms(metrics.socketMs)}</dd>
            <dt>Session ready</dt><dd>{ms(metrics.setupMs)}</dd>
            <dt>Reply latency (median)</dt><dd>{ms(percentile(latencies, 50))}</dd>
            <dt>Reply latency (90th pct)</dt><dd>{ms(percentile(latencies, 90))}</dd>
            <dt>Replies measured</dt><dd>{latencies.length}</dd>
            <dt>Agent audio received</dt><dd>{metrics.audioSecondsReceived.toFixed(1)} s</dd>
            <dt>Tokens used</dt><dd>{metrics.totalTokens ?? '—'}</dd>
            <dt>Mic capture</dt><dd>{metrics.captureMode ? `${metrics.captureMode} @ ${metrics.inputSampleRate} Hz → 16 kHz` : '—'}</dd>
          </dl>
          <p className="gemLive__hint">Reply latency runs from the end of your speech to the first sound of the answer,
            including Gemini's end-of-speech detection. Under ~1.2 s feels natural on a phone call.</p>
        </section>

        <section className="gemLive__card">
          <h2>This device</h2>
          <ul className="gemLive__checks">
            {checks.map(c => <li key={c.label} className={c.ok ? 'ok' : 'bad'}><strong>{c.ok ? '✓' : '✗'} {c.label}</strong><span>{c.detail}</span></li>)}
          </ul>
        </section>

        <section className="gemLive__card gemLive__card--wide">
          <h2>Transcript</h2>
          {transcript.length === 0
            ? <p className="gemLive__hint">The conversation appears here as Gemini transcribes it.</p>
            : <ol className="gemLive__transcript">
                {transcript.map((line, i) => <li key={i} className={`gemLive__line gemLive__line--${line.role}`}><b>{line.role === 'agent' ? 'Receptionist' : 'You'}</b> {line.text}</li>)}
              </ol>}
        </section>
      </div>
    </section>
  </main>
}
