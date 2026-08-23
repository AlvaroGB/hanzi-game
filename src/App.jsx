import { lazy, Suspense } from 'react'
import ErrorBoundary from './ErrorBoundary'

const MinimalApp = lazy(() => import('./minimal/MinimalApp.jsx'))
const HanziSamurai = lazy(() => import('./HanziSamurai'))
const Landing = lazy(() => import('./landing/Landing.jsx'))

// The minimal UI is the product. Legacy game UI is deprecated — kept only as an
// escape hatch via ?ui=legacy (or ?ui=classic). Do not add features there.
function useLegacyUI() {
  if (typeof window === 'undefined') return false
  const ui = new URLSearchParams(window.location.search).get('ui')
  return ui === 'legacy' || ui === 'classic'
}

function isAppPath() {
  if (typeof window === 'undefined') return true
  const p = window.location?.pathname || '/'
  return p === '/app' || p.startsWith('/app/')
}

export default function App() {
  const legacy = useLegacyUI()
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        {legacy ? <HanziSamurai /> : (isAppPath() ? <MinimalApp /> : <Landing />)}
      </Suspense>
    </ErrorBoundary>
  )
}
