import { useEffect, useRef } from 'react'
import type { Phase } from '../../lib/experience/session'

type Props = {
  phase: Phase
  muted: boolean
  getAnalysers: () => { input: AnalyserNode | null; output: AnalyserNode | null }
}

// Live waveform. While listening it draws the real microphone signal; while the agent speaks it draws the real
// output signal when the audio runs through Web Audio (neural voice), otherwise an activity animation, because
// browser speech synthesis does not expose its audio to the page.
export default function Waveform({ phase, muted, getAnalysers }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame = 0
    let buffer = new Uint8Array(1024)
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    const draw = (time: number) => {
      const ratio = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio)
        canvas.height = Math.round(height * ratio)
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)

      const { input, output } = getAnalysers()
      const live = phase === 'listening' && !muted ? input : phase === 'speaking' ? output : null
      const points: number[] = []
      const bars = 48
      let measured = false
      if (live) {
        if (buffer.length !== live.fftSize) buffer = new Uint8Array(live.fftSize)
        live.getByteTimeDomainData(buffer)
        const step = Math.floor(buffer.length / bars)
        let energy = 0
        for (let i = 0; i < bars; i++) {
          let peak = 0
          for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs(buffer[i * step + j] - 128) / 128)
          points.push(Math.min(1, peak * 2.4))
          energy += peak
        }
        measured = phase === 'listening' || energy > 0.02
      }
      if (!measured) {
        points.length = 0
        const active = phase === 'speaking' || phase === 'thinking'
        for (let i = 0; i < bars; i++) {
          const wave = reduceMotion ? 0.5 : (Math.sin(time / (phase === 'thinking' ? 380 : 160) + i * 0.55) + 1) / 2
          points.push(active ? (phase === 'thinking' ? 0.08 + wave * 0.12 : 0.15 + wave * 0.55) : 0.04)
        }
      }

      const gap = 3
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars)
      const colour = phase === 'speaking' ? '#00e676' : phase === 'listening' && !muted ? '#7cf5b5' : 'rgba(235, 244, 238, 0.35)'
      context.fillStyle = colour
      points.forEach((value, index) => {
        const barHeight = Math.max(3, value * (height - 6))
        const x = index * (barWidth + gap)
        const y = (height - barHeight) / 2
        context.beginPath()
        context.roundRect?.(x, y, barWidth, barHeight, barWidth / 2)
        if (!context.roundRect) context.rect(x, y, barWidth, barHeight)
        context.fill()
      })
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [phase, muted, getAnalysers])

  return <canvas ref={canvasRef} className="xpWaveform" aria-hidden="true" />
}
