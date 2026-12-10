// Adapted from Motion Primitives "Transition Panel" (https://motion-primitives.com/docs/transition-panel)
// by Julien Thibeaut (ibelick) — MIT licence. Changes for Recepta: default variants tuned for the
// site, and the outgoing panel is taken out of layout flow so the height never jumps.
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import type { Transition, Variant } from 'motion/react'
import type { ReactNode } from 'react'

export function TransitionPanel({
  children,
  activeIndex,
  className,
  transition = { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
  variants = {
    enter: { opacity: 0, y: 10, filter: 'blur(4px)' },
    center: { opacity: 1, y: 0, filter: 'blur(0px)' },
    exit: { opacity: 0, y: -10, filter: 'blur(4px)' },
  },
}: {
  children: ReactNode[]
  activeIndex: number
  className?: string
  transition?: Transition
  variants?: { enter: Variant; center: Variant; exit: Variant }
}) {
  const reduce = useReducedMotion()
  return (
    <div className={['transitionPanel', className].filter(Boolean).join(' ')}>
      <AnimatePresence initial={false} mode="popLayout">
        <m.div
          key={activeIndex}
          variants={variants}
          transition={reduce ? { duration: 0 } : transition}
          initial="enter"
          animate="center"
          exit="exit"
        >
          {children[activeIndex]}
        </m.div>
      </AnimatePresence>
    </div>
  )
}
