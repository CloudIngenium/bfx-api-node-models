/** A plain JSON object: not `null`, not an array. */
export function objectValidator (v: unknown): string | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? null : 'must be an object'
}
