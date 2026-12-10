import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isProjectionId, projectionReady } from '../shared/map'
import { loadProjection } from './projectionLoader'

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
// A link to a map in one of the extended projections registers it (a chunk of its own) before the first render, so
// the page opens in that projection; if the chunk cannot load, the page opens in the default one.
const requested = new URLSearchParams(location.search).get('projection')
if (isProjectionId(requested) && !projectionReady(requested)) void loadProjection(requested).catch(() => {}).then(render)
else render()
