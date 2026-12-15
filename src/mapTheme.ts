// The site's map style: Orbcraft's darkScientific theme (dark only, as the page) with the basemap's own colours, which
// AtlasMap.tsx draws the sphere, graticule, land and borders with, and the map tools' labels (src/tools/guides.ts).
import {mergeTheme,themeFor} from '@dajiaohuang/orbcraft/themes'

export const HALO='#061014d9'
export const mapTheme=mergeTheme(themeFor('darkScientific','dark'),{
  background:'#081115',ocean:'#0c2129',
  sphere:{stroke:'#28434b',width:1},
  graticule:{stroke:'#28414b',width:.5,label:{font:'10px ui-monospace,monospace',fill:'#a9c3c3',halo:HALO,haloWidth:3}},
  // land: the modern land fill and its coast; group: the modern borders between countries
  region:{land:'#1a3c3d',stroke:{stroke:'#3a6260',width:.65},group:{stroke:'#294a4b',width:.4}},
  scaleBar:{stroke:'#e6eee9',fill:'rgba(6,16,20,.45)',text:{font:'10px ui-sans-serif,system-ui,sans-serif',fill:'#e6eee9',halo:HALO,haloWidth:3}},
  label:{place:{font:'11px ui-sans-serif,system-ui,sans-serif',fill:'#f6f2c4',halo:HALO,haloWidth:3},line:{font:'600 12px ui-sans-serif,system-ui,sans-serif',fill:'#ffffff',halo:HALO,haloWidth:3}},
})
