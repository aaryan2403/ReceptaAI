import type { AnimationItem } from 'lottie-web'
import type { ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'

type PreloadGateProps = {
  children: ReactNode
}

export default function PreloadGate({ children }: PreloadGateProps) {
  const [isDone, setIsDone] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const animRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let isFinished = false
    const minVisibleMs = 1200
    const exitMs = 500
    const start = performance.now()

    const finish = () => {
      if (isFinished) return
      isFinished = true

      const elapsed = performance.now() - start
      const remaining = Math.max(0, minVisibleMs - elapsed)

      window.setTimeout(() => {
        setIsExiting(true)

        window.setTimeout(() => {
          setIsDone(true)
        }, exitMs)
      }, remaining)
    }

    const animContainer = animRef.current
    let animInstance: AnimationItem | null = null
    let cancelled = false

    // Loaded on demand so the animation library stays out of the main bundle.
    if (animContainer) {
      void import('lottie-web').then(({ default: lottie }) => {
        if (cancelled) return
        animInstance = lottie.loadAnimation({
          container: animContainer,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          path: '/components/BlobLoad.json',
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
          },
        })
      }).catch(() => undefined)
    }

    const finishTimer = window.setTimeout(() => {
      finish()
    }, 1600)

    return () => {
      cancelled = true
      window.clearTimeout(finishTimer)
      animInstance?.destroy()
    }
  }, [])

  // The page renders underneath the overlay from the start, so its content is
  // part of the prerendered HTML (crawlable) and ready when the overlay fades.
  return (
    <>
      {children}
      {!isDone && <PreloadOverlay animRef={animRef} isExiting={isExiting} />}
    </>
  )
}

function PreloadOverlay({ animRef, isExiting }: { animRef: RefObject<HTMLDivElement | null>; isExiting: boolean }) {
  return (
    <div className={isExiting ? 'preload preload--exit' : 'preload'} aria-hidden="true">
      <div className="preloadGlow" />

      <div className="preloadContent">
        <div
          ref={animRef}
          className="preloadAnim"
          aria-hidden="true"
        />

        <div className="preloadBrand">
          RECEPTA
        </div>

        <div className="preloadTagline">
          AI RECEPTIONIST
        </div>

        <div className="preloadStatus">
          <span className="preloadStatusDot" />
          Preparing your workspace
        </div>
      </div>
    </div>
  )
}
