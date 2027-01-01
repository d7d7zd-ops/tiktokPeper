export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** 与帧率无关的指数趋近 */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
/** 值噪声，-1..1；wrap 给定时按该格数循环，用来做无缝贴图 */
export function noise(x, y, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y)
  let u = x - xi, v = y - yi
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const m = wrap ? (n) => ((n % wrap) + wrap) % wrap : (n) => n
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1)
  return lerp(lerp(hash(x0, y0), hash(x1, y0), u), lerp(hash(x0, y1), hash(x1, y1), u), v) * 2 - 1
}
export function fbm(x, y, oct = 4, wrap = 0) {
  let s = 0, a = 0.5
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, y, wrap)
    x *= 2; y *= 2; wrap *= 2; a *= 0.5
  }
  return s
}
