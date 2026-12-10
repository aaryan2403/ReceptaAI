import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import './HeroFilm.css'

// The text-free cut of the Recepta product film (made in Remotion, see /video), playing as the
// hero backdrop. The prerendered page carries only a still poster, so the film never slows the
// first paint. The video loads once the hero is on screen and plays muted and looping. With
// reduced motion or Data Saver it stays a still image until the visitor presses play.
const FILM = { src: '/media/recepta-backdrop.mp4', poster: '/media/recepta-backdrop.webp' }
// The film opens on black; start just after its fade-in so the poster hands over cleanly.
const START_AT = 0.8

type Status = 'idle' | 'playing' | 'paused'

function load(video: HTMLVideoElement) {
  if (video.getAttribute('src')) return
  video.src = FILM.src
  video.currentTime = START_AT
}

export default function HeroFilm() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const frameRef = useRef<HTMLDivElement | null>(null)
  const userPaused = useRef(false)
  const [status, setStatus] = useState<Status>('idle')

  useEffect(() => {
    const video = videoRef.current
    const frame = frameRef.current
    if (!video || !frame) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
    if (reduced || saveData) return

    const io = new IntersectionObserver(([entry]) => {
      if (userPaused.current) return
      if (entry.isIntersecting) {
        load(video)
        void video.play().catch(() => { /* Autoplay refused: the play button remains. */ })
      } else if (!video.paused) {
        video.pause()
      }
    }, { threshold: 0.1 })
    io.observe(frame)
    return () => io.disconnect()
  }, [])

  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      userPaused.current = false
      load(video)
      void video.play()
    } else {
      userPaused.current = true
      video.pause()
    }
  }

  return (
    <div className="heroFilm" ref={frameRef} data-status={status}>
      <img className="heroFilmPoster" src={FILM.poster} width={1280} height={720} alt="" decoding="async" fetchPriority="low" />
      <video
        ref={videoRef}
        className="heroFilmVideo"
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={() => setStatus('playing')}
        onPause={() => setStatus('paused')}
      />
      <div className="heroFilmShade" aria-hidden="true" />
      <button
        type="button"
        className="heroFilmToggle"
        onClick={toggle}
        aria-label={status === 'playing' ? 'Pause the background film' : 'Play the background film'}
      >
        {status === 'playing' ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}
