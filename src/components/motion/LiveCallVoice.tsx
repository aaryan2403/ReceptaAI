// The hero's live call: two voices taking turns, drawn the way a real recording looks — a
// scrolling amplitude trace built from syllables, word gaps and sentence pauses — with the
// transcript writing itself in step with the audio. Caller is ivory, Recepta is green.
// Original Recepta component; a single requestAnimationFrame loop that stops when off screen.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { prefersReducedMotion } from './reducedMotion'

type Speaker = 'caller' | 'recepta'
type Turn = { speaker: Speaker; text: string }
type Word = { text: string; start: number }
type Syllable = { start: number; end: number; strength: number }
type TimedTurn = Turn & { start: number; end: number; words: Word[]; syllables: Syllable[] }

const LIVE_CALL: Turn[] = [
  { speaker: 'caller', text: 'Hi, my basement is flooding. Is anyone available tonight?' },
  { speaker: 'recepta', text: 'I can get this to the on-call plumber right now. What is the address?' },
  { speaker: 'caller', text: '42 Birchmount Road, in Scarborough.' },
  { speaker: 'recepta', text: 'Thanks, Dana. Your request is with the team, and they will call you back shortly.' },
]

const SAMPLE_HZ = 50
const BAR_STEP = 4

// Deterministic randomness so the server render and every replay look the same.
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function buildTimeline(turns: Turn[]) {
  const rand = seeded(7)
  let t = 0.4
  const timed: TimedTurn[] = turns.map(turn => {
    const start = t
    const words: Word[] = []
    const syllables: Syllable[] = []
    for (const raw of turn.text.split(' ')) {
      words.push({ text: raw, start: t })
      const letters = raw.replace(/[^a-z0-9]/gi, '').length
      const count = Math.max(1, Math.round(letters / 3.2))
      for (let i = 0; i < count; i++) {
        const length = 0.11 + rand() * 0.09
        syllables.push({ start: t, end: t + length, strength: 0.45 + rand() * 0.55 })
        t += length
      }
      t += 0.05 + rand() * 0.04
      if (/[,]$/.test(raw)) t += 0.16
      if (/[.?!]$/.test(raw)) t += 0.32
    }
    const end = t
    t += 0.7
    return { ...turn, start, end, words, syllables }
  })
  return { turns: timed, duration: t + 0.8 }
}

function amplitudeAt(turns: TimedTurn[], time: number, noise: number): { a: number; speaker: Speaker | null } {
  for (const turn of turns) {
    if (time < turn.start - 0.05 || time > turn.end + 0.05) continue
    let a = 0
    for (const s of turn.syllables) {
      if (time < s.start || time > s.end) continue
      const phase = (time - s.start) / (s.end - s.start)
      a = Math.max(a, Math.pow(Math.sin(Math.PI * phase), 0.7) * s.strength)
    }
    // Voiced sound is never perfectly smooth: add fine-grained texture.
    return { a: a > 0 ? a * (0.78 + noise * 0.32) : 0.03 * noise, speaker: turn.speaker }
  }
  return { a: 0.015 * noise, speaker: null }
}

export default function LiveCallVoice() {
  const { turns, duration } = useMemo(() => buildTimeline(LIVE_CALL), [])
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [playing, setPlaying] = useState(true)
  // Which turn is being spoken and how many of its words are out. The first render (and the
  // reduced-motion view) shows the end of the call in full; the animation takes over from there.
  const [caption, setCaption] = useState({ turn: turns.length - 1, words: turns[turns.length - 1].words.length })

  useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const isReduced = prefersReducedMotion()

    let width = 0
    let height = 0
    let history: { a: number; speaker: Speaker | null }[] = []
    let clock = 0
    let carry = 0
    let visible = true
    const rand = seeded(11)
    let smoothNoise = 0.5

    const nextNoise = () => {
      smoothNoise += (rand() - smoothNoise) * 0.6
      return smoothNoise
    }

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = root.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const capacity = Math.ceil(width / BAR_STEP) + 2
      if (isReduced) {
        // A still snapshot of the whole conversation, squeezed to fit the width.
        history = Array.from({ length: capacity }, (_, i) => amplitudeAt(turns, (i / capacity) * duration, nextNoise()))
      } else if (history.length > capacity) {
        history = history.slice(-capacity)
      }
      draw()
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const mid = height / 2
      const n = history.length
      for (let i = 0; i < n; i++) {
        const sample = history[i]
        const x = width - (n - 1 - i) * BAR_STEP - 2
        if (x < 0) continue
        const h = Math.max(1, sample.a * (height * 0.46))
        const age = x / width
        const alpha = 0.12 + Math.pow(age, 1.6) * 0.88
        ctx.fillStyle = sample.speaker === 'recepta'
          ? `rgba(0, 200, 83, ${alpha})`
          : `rgba(253, 251, 229, ${alpha * (sample.speaker ? 0.9 : 0.35)})`
        ctx.beginPath()
        ctx.roundRect(x, mid - h, 2, h * 2, 1)
        ctx.fill()
      }
    }

    const ro = new ResizeObserver(resize)
    ro.observe(root)
    resize()

    if (isReduced) return () => ro.disconnect()

    let lastTurn = -1
    let lastWords = -1
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const deltaMs = now - last
      last = now
      if (!visible || !root.dataset.playing) return
      const dt = Math.min(deltaMs, 64) / 1000
      carry += dt
      while (carry >= 1 / SAMPLE_HZ) {
        carry -= 1 / SAMPLE_HZ
        clock += 1 / SAMPLE_HZ
        if (clock > duration) clock = 0
        history.push(amplitudeAt(turns, clock, nextNoise()))
      }
      const capacity = Math.ceil(width / BAR_STEP) + 2
      if (history.length > capacity) history.splice(0, history.length - capacity)
      draw()

      // Caption follows the audio: the latest turn that has started, and its spoken words.
      let turnIndex = 0
      turns.forEach((turn, i) => { if (clock >= turn.start) turnIndex = i })
      const spoken = turns[turnIndex].words.filter(word => clock >= word.start).length
      if (turnIndex !== lastTurn || spoken !== lastWords) {
        lastTurn = turnIndex
        lastWords = spoken
        setCaption({ turn: turnIndex, words: spoken })
        root.dataset.started = 'true'
      }
    }
    frame = requestAnimationFrame(tick)

    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }, { threshold: 0 })
    io.observe(root)
    const onVisibility = () => { visible = document.visibilityState === 'visible' }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [turns, duration])

  const current = turns[caption.turn]
  const previous = caption.turn > 0 ? turns[caption.turn - 1] : null
  const speakerName = (s: Speaker) => (s === 'recepta' ? 'Recepta' : 'Caller')

  return (
    <div className="liveCall" ref={rootRef} data-playing={playing ? 'true' : undefined}>
      <div className="liveCallHead">
        <span className="liveCallStatus"><span className="liveCallDot" aria-hidden="true" />Example call, 2:14 a.m.</span>
        <span className="liveCallLegend" aria-hidden="true">
          <span className="liveCallKey liveCallKeyCaller">Caller</span>
          <span className="liveCallKey liveCallKeyRecepta">Recepta</span>
        </span>
        <button
            type="button"
            className="liveCallToggle"
            onClick={() => setPlaying(p => !p)}
            aria-pressed={!playing}
            aria-label={playing ? 'Pause the example call' : 'Play the example call'}
          >
            {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          </button>
      </div>
      <canvas ref={canvasRef} className="liveCallWave" aria-hidden="true" />
      <div className="liveCallTranscript" aria-hidden="true">
        <p className="liveCallLine liveCallLinePrev" data-speaker={previous?.speaker ?? 'none'}>
          {previous && <><span className="liveCallWho">{speakerName(previous.speaker)}</span>{previous.text}</>}
        </p>
        <p className="liveCallLine" data-speaker={current.speaker} key={caption.turn}>
          <span className="liveCallWho">{speakerName(current.speaker)}</span>
          {current.words.map((word, i) => (
            <span key={i} className="liveCallWord" data-spoken={i < caption.words ? 'true' : 'false'}>{word.text} </span>
          ))}
        </p>
      </div>
      {/* The full conversation, for screen readers. */}
      <ol className="srOnly">
        {LIVE_CALL.map((turn, i) => <li key={i}>{speakerName(turn.speaker)}: {turn.text}</li>)}
      </ol>
    </div>
  )
}
