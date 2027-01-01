import '@fontsource-variable/nunito'
import '@fontsource-variable/baloo-2'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fira-code'
import React from "react"
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import './codenext.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Let the opening screen finish its drawing, then lift it away.
const boot = document.getElementById('boot')
if (boot) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fonts = Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => window.setTimeout(r, 2500))])
  void fonts.then(() => window.setTimeout(() => {
    boot.classList.add('out')
    window.setTimeout(() => boot.remove(), 750)
  }, calm ? 0 : Math.max(0, 2100 - performance.now())))
}
