import { useEffect } from 'react'
import type { RefObject } from 'react'

type GsapModule = typeof import('./gsap')

/**
 * Runs GSAP setup after GSAP has been loaded on demand. Everything created inside `setup`
 * (tweens, ScrollTriggers, SplitText, matchMedia) is recorded in a gsap.context and reverted on
 * cleanup, the same guarantee useGSAP gives.
 */
export function useGsapEffect(setup: (mod: GsapModule) => void | (() => void), scope: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    let cancelled = false
    let revert: (() => void) | undefined
    void import('./gsap').then(mod => {
      if (cancelled || !scope.current) return
      const ctx = mod.gsap.context(() => setup(mod), scope.current)
      revert = () => ctx.revert()
    })
    return () => {
      cancelled = true
      revert?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
