import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceSession } from '../../lib/experience/session'
import type { ExperienceAgent } from '../../lib/experience/types'

export type ActiveDemo = { agent: ExperienceAgent; session: ExperienceSession | null }

// Owns the one live session on a page and guarantees it is ended (microphone and audio released) when the demo is
// closed, another demo starts, the user navigates away or the tab is hidden for good.
export function useDemoHost(onClosed?: () => void) {
  const [active, setActive] = useState<ActiveDemo | null>(null)
  const sessionRef = useRef<ExperienceSession | null>(null)

  useEffect(() => {
    const holder = sessionRef
    const onPageHide = () => holder.current?.end('navigation')
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      holder.current?.end('navigation')
    }
  }, [])

  const open = useCallback((agent: ExperienceAgent) => setActive({ agent, session: null }), [])

  // Call directly from a click handler so audio can start (user-gesture requirement).
  const start = useCallback((agent: ExperienceAgent, create: () => ExperienceSession) => {
    sessionRef.current?.end('user')
    const session = create()
    sessionRef.current = session
    setActive({ agent, session })
    void session.start()
  }, [])

  const close = useCallback(() => {
    sessionRef.current?.end('user')
    sessionRef.current = null
    setActive(null)
    onClosed?.()
  }, [onClosed])

  return { active, open, start, close }
}
