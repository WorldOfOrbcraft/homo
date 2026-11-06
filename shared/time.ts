/** Years before 1950 (BP). Geological ages are approximate, not calibrated dates. */
export const MAX_AGE = 7_000_000
export const KNEE = 1_000
export function ageToPosition(age: number, maxAge = MAX_AGE): number {
  return 1 - Math.log1p(Math.max(0, Math.min(maxAge, age)) / KNEE) / Math.log1p(maxAge / KNEE)
}
export function positionToAge(position: number, maxAge = MAX_AGE): number {
  return KNEE * Math.expm1((1 - Math.max(0, Math.min(1, position))) * Math.log1p(maxAge / KNEE))
}
export function formatAge(age: number): string {
  if (age === 0) return '0 BP · 1950'
  if (age >= 1_000_000) return `${Number((age / 1_000_000).toFixed(2))} Ma`
  if (age >= 1_000) return `${Number((age / 1_000).toFixed(1))} ka`
  return `${Math.round(age)} BP`
}
