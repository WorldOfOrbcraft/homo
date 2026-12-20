// Types for src/orbClimateLab.js, the standalone climate-experiment bundle MapTools imports on demand. The bundle
// registers window.openOrbClimateLab when it loads; nothing is exported, so the global is optional here and every
// caller checks it before use.
export {}
declare global {
  interface Window {
    openOrbClimateLab?: (options: {scenario: 'earth'; host: 'Homo'}) => unknown
  }
}
