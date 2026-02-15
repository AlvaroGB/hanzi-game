import HanziSamurai from './HanziSamurai'
import ErrorBoundary from './ErrorBoundary'

export default function App() {
  return (
    <ErrorBoundary>
      <HanziSamurai />
    </ErrorBoundary>
  )
}
