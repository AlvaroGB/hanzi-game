import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// StrictMode removed — it double-mounts effects which breaks
// the imperative canvas game loop (creates duplicate RAF loops)
createRoot(document.getElementById('root')).render(
  <App />,
)
