import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import './ProcessFilm.css'

// The 20-second Recepta product film (made in Remotion, see /video), shown in the "How Recepta works" section of the homepage.
// The prerendered page carries only a still poster, so the film never slows the first paint.
// The browser downloads the cut that fits the screen (16:9 or 4:5) once the hero is visible,
// and plays it muted and looping. With reduced motion or Data Saver it waits for a tap instead.
const PORTRAIT_QUERY = '(max-width: 700px)'
const FILM = {
  landscape: { src: '/media/recepta-how-it-works-16x9.mp4', poster: '/media/recepta-how-it-works-16x9.webp' },
  portrait: { src: '/media/recepta-how-it-works-4x5.mp4', poster: '/media/recepta-how-it-works-4x5.webp' },
}
// The film opens on black; start just after its fade-in so the poster hands over cleanly.
const START_AT = 0.8

type Status = 'idle' | 'playing' | 'paused'

export default function ProcessFilm() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const frameRef = useRef<HTMLDivElement | null>(null)
  const userPaused = useRef(false)
  const [status, setStatus] = useState<Status>('idle')

  useEffect(() => {
    const video = videoRef.current
    const frame = frameRef.current
    if (!video || !frame) return
    const cut = window.matchMedia(PORTRAIT_QUERY).matches ? FILM.portrait : FILM.landscape
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
    const autoplay = !reduced && !saveData

    const load = () => {
      if (video.getAttribute('src')) return
      video.src = cut.src
      video.currentTime = START_AT
    }

    const io = new IntersectionObserver(([entry]) => {
      if (!autoplay || userPaused.current) return
      if (entry.isIntersecting) {
        load()
        void video.play().catch(() => { /* Autoplay refused: the play button remains. */ })
      } else if (!video.paused) {
        video.pause()
      }
    }, { threshold: 0.25 })
    io.observe(frame)
    return () => io.disconnect()
  }, [])

  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      userPaused.current = false
      if (!video.getAttribute('src')) {
        video.src = (window.matchMedia(PORTRAIT_QUERY).matches ? FILM.portrait : FILM.landscape).src
        video.currentTime = START_AT
      }
      void video.play()
    } else {
      userPaused.current = true
      video.pause()
    }
  }

  return (
    <figure className="processFilm" ref={frameRef} data-status={status}>
      <picture>
        <source media={PORTRAIT_QUERY} srcSet={FILM.portrait.poster} width={864} height={1080} />
        <img
          className="processFilmPoster"
          src={FILM.landscape.poster}
          width={1920}
          height={1080}
          alt=""
          decoding="async"
          fetchPriority="low"
        />
      </picture>
      <video
        ref={videoRef}
        className="processFilmVideo"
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
      <button
        type="button"
        className="processFilmToggle"
        onClick={toggle}
        aria-label={status === 'playing' ? 'Pause the how-it-works film' : 'Play the how-it-works film'}
      >
        {status === 'playing' ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {status === 'idle' && <span>Watch the film</span>}
      </button>
      <figcaption className="processFilmCaption">
        A 20-second film: a customer calls a plumbing company at 2:14 a.m. and no one picks up.
        Recepta answers, talks with the caller, captures their name, number, address and issue,
        books an emergency appointment for 10:30 p.m. and notifies the owner on their phone.
      </figcaption>
    </figure>
  )
}
