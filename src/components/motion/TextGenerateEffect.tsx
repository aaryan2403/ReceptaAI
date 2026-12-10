// Adapted from Aceternity UI "Text Generate Effect" (https://ui.aceternity.com/components/text-generate-effect)
// — a free Aceternity UI component, licensed for use in commercial end products. Changes for
// Recepta: the same staggered blur-to-clear reveal, but run by CSS transitions (no animation
// library in the first download), played only when `play` is true so it can follow the scroll
// story, and shown immediately when reduced motion is requested (see Motion.css).
import type { CSSProperties } from 'react'

export function TextGenerateEffect({
  words,
  className,
  play = true,
  duration = 0.45,
  wordDelay = 0.06,
}: {
  words: string
  className?: string
  play?: boolean
  duration?: number
  wordDelay?: number
}) {
  return (
    <p className={['textGenerate', className].filter(Boolean).join(' ')} data-play={play ? 'true' : 'false'}>
      {words.split(' ').map((word, i) => (
        <span key={`${word}-${i}`} style={{ '--tg-delay': `${i * wordDelay}s`, '--tg-duration': `${duration}s` } as CSSProperties}>
          {word}{' '}
        </span>
      ))}
    </p>
  )
}
