import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Orbcraft's tokens, page base and component looks (0.27, all in @layer oc.*), the dark-scientific preset, then the
// site's own --oc-* values and rules (src/index.css), which win without !important.
import '@dajiaohuang/orbcraft/styles/tokens.css'
import '@dajiaohuang/orbcraft/styles/base.css'
import '@dajiaohuang/orbcraft/styles/components.css'
import '@dajiaohuang/orbcraft/styles/ui.css'
import '@dajiaohuang/orbcraft/styles/themes/dark-scientific.css'
import './index.css'
import App from './App.tsx'
import { readProjectionChoice } from '@dajiaohuang/orbcraft/projections/catalog'
import { projectionReady } from '../shared/map'
import { projectionOptions } from './projectionLoader'

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
// A link to a map in one of the extended projections registers it (a chunk of its own) before the first render, so
// the page opens in that projection; if the chunk cannot load, the page opens in the default one.
const requested = readProjectionChoice(projectionOptions, new URLSearchParams(location.search).get('projection'))
if (requested.load && !projectionReady(requested.id)) void requested.load().catch(() => {}).then(render)
else render()
