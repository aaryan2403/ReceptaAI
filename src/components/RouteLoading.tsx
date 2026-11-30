import { Suspense } from 'react'
import type { ReactNode } from 'react'
import DashboardLoader from './DashboardLoader'

/** Suspense boundary for lazily loaded (private) routes. */
export default function RouteLoading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<DashboardLoader text="Loading…" />}>{children}</Suspense>
}
