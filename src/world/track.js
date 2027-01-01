import { clamp, fbm, noise, rng, smooth } from '../util.js'
import { RACE } from '../config.js'

/* 赛道沿 +z 下山：s 就是 z。所有东西都通过这几个函数贴到同一座山上。 */
export const SLOPE = 0.215
let seed = 0
let kickers = []

export function setTrackSeed(n) {
  seed = (n * 37.7) % 1000
  const r = rng(n * 991 + 7)
  kickers = []
  for (let s = 210; s < RACE.length - 160; s += 230 + r() * 120) kickers.push({ s, h: 1.5 + r() * 1.1 })
}
setTrackSeed(1)
export const getKickers = () => kickers

export const centerX = (s) => 15 * Math.sin(s * 0.0062 + seed) + 7 * Math.sin(s * 0.0141 + seed * 2)
export const heading = (s) =>
  Math.atan(15 * 0.0062 * Math.cos(s * 0.0062 + seed) + 7 * 0.0141 * Math.cos(s * 0.0141 + seed * 2))

/** 不含跳台的平滑坡面，镜头用它，避免画面抖 */
export const baseY = (s) => -SLOPE * s + 2.6 * Math.sin(s * 0.019 + seed) + 1.1 * Math.sin(s * 0.043 + seed * 3)

export function roadY(s) {
  let y = baseY(s)
  for (const k of kickers) {
    const d = s - k.s
    if (d > -16 && d < 3) y += k.h * (d < 0 ? smooth(-16, 0, d) : 1 - smooth(0, 3, d))
  }
  return y
}
export const lateral = (x, z) => (x - centerX(z)) * Math.cos(heading(z))

export function groundY(x, z) {
  const u = x - centerX(z), a = Math.abs(u)
  if (a < 11.5) return roadY(z) + 0.05 * noise(x * 0.5, z * 0.5)
  const k = smooth(11.5, 30, a)
  const road = a < 30 ? roadY(z) : baseY(z)
  const berm = 0.75 * smooth(11.5, 14.5, a) * (1 - smooth(15, 21, a))
  const hills = (fbm(x * 0.013 + seed, z * 0.013, 4) * 17 + 3) * smooth(17, 90, a)
  const rise = Math.max(0, a - 24) * (u < 0 ? 0.2 : 0.13)
  return road * (1 - k) + baseY(z) * k + berm + hills + rise + fbm(x * 0.11, z * 0.11, 2) * 0.7 * k
}
/** 赛道坐标 (s, u) → 世界坐标 */
export function toWorld(s, u, out) {
  const h = heading(s)
  out.x = centerX(s) + Math.cos(h) * u
  out.z = s - Math.sin(h) * u
  return out
}
export const progress = (s) => clamp(s / RACE.length)
