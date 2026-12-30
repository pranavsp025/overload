import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './index.css'
import App from './App'

if (import.meta.env.PROD) {
  navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' }) // opens without internet
  navigator.storage?.persist?.() // ask the browser not to clear the log when space runs low
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
