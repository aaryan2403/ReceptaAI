// Adapted from Motion Primitives "Animated Background" (https://motion-primitives.com/docs/animated-background)
// by Julien Thibeaut (ibelick) — MIT licence. Changes for Recepta: plain CSS classes, controlled
// `value` so the parent owns selection, and the highlight is a shared-layout element so it slides
// between the chips instead of fading.
import { Children, cloneElement, useId } from 'react'
import type { ReactElement } from 'react'
import { AnimatePresence, m } from 'motion/react'
import type { Transition } from 'motion/react'

type Child = ReactElement<{ 'data-id': string; className?: string; children?: React.ReactNode; onClick?: () => void }>

export function AnimatedBackground({
  children,
  value,
  onValueChange,
  className,
  transition = { type: 'spring', bounce: 0.18, duration: 0.45 },
}: {
  children: Child[] | Child
  value: string | null
  onValueChange: (id: string) => void
  className?: string
  transition?: Transition
}) {
  const uniqueId = useId()

  return Children.map(children, (child: Child, index) => {
    const id = child.props['data-id']
    const active = value === id
    return cloneElement(
      child,
      {
        key: index,
        className: ['animatedBgItem', child.props.className].filter(Boolean).join(' '),
        'data-checked': active ? 'true' : 'false',
        onClick: () => onValueChange(id),
      } as never,
      <>
        <AnimatePresence initial={false}>
          {active && (
            <m.span
              className={['animatedBgHighlight', className].filter(Boolean).join(' ')}
              layoutId={`background-${uniqueId}`}
              transition={transition}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>
        <span className="animatedBgLabel">{child.props.children}</span>
      </>,
    )
  })
}
