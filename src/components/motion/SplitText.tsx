// Adapted from React Bits "SplitText" (https://reactbits.dev/text-animations/split-text)
// by David Haz — MIT + Commons Clause (free for commercial use in a product; the component
// itself may not be resold). Changes for Recepta: plain CSS instead of Tailwind, masked "rise"
// effect only, prerender-safe (no hidden SSR content), and an explicit reduced-motion path.
import { useRef } from 'react'
import type { CSSProperties } from 'react'
import { prefersReducedMotion } from './reducedMotion'
import { useGsapEffect } from './useGsapEffect'

type Tag = 'h1' | 'h2' | 'h3' | 'p' | 'span'

export interface SplitTextProps {
  text: string
  tag?: Tag
  className?: string
  style?: CSSProperties
  splitType?: 'chars' | 'words' | 'lines'
  /** Stagger between pieces, in ms. */
  delay?: number
  /** Duration of each piece, in seconds. */
  duration?: number
  /** Seconds to wait before starting. */
  startDelay?: number
  mask?: boolean
  onComplete?: () => void
}

export default function SplitText({
  text,
  tag: Tag = 'p',
  className,
  style,
  splitType = 'chars',
  delay = 40,
  duration = 1.1,
  startDelay = 0,
  mask = true,
  onComplete,
}: SplitTextProps) {
  const ref = useRef<HTMLElement | null>(null)

  useGsapEffect(({ gsap, EASE, SplitText: GSAPSplitText }) => {
    const el = ref.current
    if (!el) return
    if (prefersReducedMotion()) {
      el.dataset.splitReady = 'true'
      onComplete?.()
      return
    }

    let tween: ReturnType<typeof gsap.fromTo> | undefined
    const split = new GSAPSplitText(el, {
      type: splitType,
      mask: mask ? splitType : undefined,
      charsClass: 'splitChar',
      wordsClass: 'splitWord',
      linesClass: 'splitLine',
      reduceWhiteSpace: false,
      onSplit(self) {
        const pieces = self[splitType]
        tween?.kill()
        tween = gsap.fromTo(
          pieces,
          { yPercent: 110, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration,
            ease: EASE.expo,
            delay: startDelay,
            stagger: delay / 1000,
            onStart: () => { el.dataset.splitReady = 'true' },
            onComplete: () => onComplete?.(),
          },
        )
        return tween
      },
    })

    // Screen readers read the original string, not the individual letters.
    el.setAttribute('aria-label', text)

    return () => split.revert()
  }, ref, [text])

  return (
    <Tag ref={ref as never} className={['splitText', className].filter(Boolean).join(' ')} style={style}>
      {text}
    </Tag>
  )
}
