import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { inspectDevice, planEngine, type DeviceReport, type PlanPreferences } from '../../lib/experience/capabilities'
import { isModelCached } from '../../lib/experience/runtime'
import type { ExperienceSession } from '../../lib/experience/session'
import type { ExperienceAgent, ExperienceSettings } from '../../lib/experience/types'

// Device checks and engine plan. Runs once per page; no model is downloaded here.
export function useExperienceEngine(settings: ExperienceSettings | null) {
  const [device, setDevice] = useState<DeviceReport | null>(null)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<PlanPreferences>({ neuralVoice: false, forceText: false })
  const [cache, setCache] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let alive = true
    inspectDevice()
      .then(report => { if (alive) setDevice(report) })
      .catch(error => { if (alive) setDeviceError(error instanceof Error ? error.message : 'Device check failed.') })
    return () => { alive = false }
  }, [])

  const plan = useMemo(() => (device && settings ? planEngine(device, settings, prefs) : null), [device, settings, prefs])
  const modelId = plan?.mode === 'webgpu' ? plan.modelId : null

  useEffect(() => {
    if (!modelId || modelId in cache) return
    let alive = true
    isModelCached(modelId).then(cached => { if (alive) setCache(current => ({ ...current, [modelId]: cached })) })
    return () => { alive = false }
  }, [modelId, cache])

  const modelCached = modelId ? cache[modelId] ?? null : null
  const refreshCache = useCallback(() => setCache({}), [])
  return { device, deviceError, plan, prefs, setPrefs, modelCached, refreshCache }
}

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
