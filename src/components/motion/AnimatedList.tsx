// Adapted from Magic UI "Animated List" (https://magicui.design/docs/components/animated-list)
// — MIT licence. Changes for Recepta: plain CSS classes, a `play` switch so the sequence only
// runs when the viewer reaches it, and no motion at all when reduced motion is requested.
import { Children, memo, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'

export function AnimatedListItem({ children }: { children: ReactNode }) {
  return (
    <m.div
      layout
      initial={{ scale: 0.92, opacity: 0, y: -8 }}
      animate={{ scale: 1, opacity: 1, y: 0, originY: 0 }}
      exit={{ scale: 0.92, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 350, damping: 40 }}
      className="animatedListItem"
    >
      {children}
    </m.div>
  )
}

export const AnimatedList = memo(function AnimatedList({
  children,
  className,
  delay = 900,
  play = true,
  startFull = false,
}: {
  children: ReactNode
  className?: string
  delay?: number
  play?: boolean
  /** Render every item from the start (server render, reduced motion). Remount to restart. */
  startFull?: boolean
}) {
  const reduce = useReducedMotion()
  const items = useMemo(() => Children.toArray(children), [children])
  const [index, setIndex] = useState(() => (startFull ? items.length - 1 : 0))
  const shown = index

  useEffect(() => {
    if (reduce || !play || index >= items.length - 1) return
    const timeout = window.setTimeout(() => setIndex(i => i + 1), delay)
    return () => window.clearTimeout(timeout)
  }, [index, delay, items.length, play, reduce])

  const visible = items.slice(0, shown + 1).reverse()

  return (
    <div className={['animatedList', className].filter(Boolean).join(' ')}>
      <AnimatePresence initial={false}>
        {visible.map(item => (
          <AnimatedListItem key={(item as { key: string }).key}>{item}</AnimatedListItem>
        ))}
      </AnimatePresence>
    </div>
  )
})
