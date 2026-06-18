import { lazy, Suspense } from 'react'
import HanziSamurai from './HanziSamurai'
import ErrorBoundary from './ErrorBoundary'

const MinimalApp = lazy(() => import('./minimal/MinimalApp.jsx'))

function useMinimalUI() {
  if (typeof window === 'undefined') return false
  const sp = new URLSearchParams(window.location.search)
  return sp.get('ui') === 'minimal'
}

export default function App() {
  const minimal = useMinimalUI()
  return (
    <ErrorBoundary>
      {minimal ? (
        <Suspense fallback={null}>
          <MinimalApp />
        </Suspense>
      ) : (
        <HanziSamurai />
      )}
    </ErrorBoundary>
  )
}
