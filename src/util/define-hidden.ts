/**
 * Stores `value` on `obj` as a non-enumerable, writable field: `obj[key]`
 * reads and writes it as before, while `JSON.stringify(obj)`, `{ ...obj }`
 * and `console.log(obj)` leave it out.
 */
export function defineHidden (obj: object, key: string, value: unknown): void {
  Object.defineProperty(obj, key, { value, writable: true, enumerable: false, configurable: true })
}
