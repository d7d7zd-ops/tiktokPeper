import * as THREE from 'three'
import { clamp, fbm, lerp, noise, rng } from '../util.js'

/* 全部贴图现场画出来：一张反照率 + 由高度推出来的法线，都是无缝的。 */
const canvas = (w, h = w) => {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return [c, c.getContext('2d', { willReadFrequently: true })]
}
const tex = (c, { srgb = true, repeat = true, aniso = 8 } = {}) => {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  return t
}
/** 亮度/高度画布 → 切线空间法线 */
function normalFrom(c, strength = 2) {
  const w = c.width, h = c.height
  const src = c.getContext('2d').getImageData(0, 0, w, h).data
  const [o, g] = canvas(w, h)
  const img = g.createImageData(w, h), d = img.data
  const H = (x, y) => { const i = (((y + h) % h) * w + ((x + w) % w)) * 4; return (src[i] * 0.3 + src[i + 1] * 0.6 + src[i + 2] * 0.1) / 255 }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength
    const l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return tex(o, { srgb: false })
}
/** 靠边的笔触在对侧补画，保证平铺无缝 */
function wrapDraw(g, size, x, y, r, fn) {
  const xs = [0], ys = [0]
  if (x < r) xs.push(size); if (x > size - r) xs.push(-size)
  if (y < r) ys.push(size); if (y > size - r) ys.push(-size)
  for (const ox of xs) for (const oy of ys) { g.save(); g.translate(x + ox, y + oy); fn(); g.restore() }
}
function fillNoise(g, size, colorAt) {
  const img = g.createImageData(size, size), d = img.data
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = colorAt(x / size, y / size), i = (y * size + x) * 4
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`

const ground = {
  grass(r, S) {
    const [c, g] = canvas(S)
    g.fillStyle = '#1d2a10'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 17000; i++) {
      const t = i / 17000, x = r() * S, y = r() * S, L = 7 + r() * 17, a = r() * 6.28
      const dry = r() < 0.1
      g.strokeStyle = dry ? hsl(48 + r() * 12, 38, 24 + t * 30) : hsl(76 + r() * 26, 38 + r() * 20, 15 + t * 29 + r() * 8)
      g.lineWidth = 0.8 + r() * 1.5
      wrapDraw(g, S, x, y, L, () => {
        g.beginPath(); g.moveTo(0, 0)
        g.quadraticCurveTo(Math.cos(a) * L * 0.5, Math.sin(a) * L * 0.5, Math.cos(a + 0.5) * L, Math.sin(a + 0.5) * L); g.stroke()
      })
    }
    return c
  },
  dirt(r, S, base = [158, 124, 88], stones = 1500, hue = 30, sat = 20) {
    const [c, g] = canvas(S)
    fillNoise(g, S, (u, v) => {
      const n = fbm(u * 8, v * 8, 5, 8) * 1.1 + noise(u * 190, v * 190, 190) * 0.13
      const k = 0.86 + n * 0.42
      return [base[0] * k, base[1] * k, base[2] * k]
    })
    for (let i = 0; i < stones; i++) {
      const q = r() ** 4 * 10 + 1.2, x = r() * S, y = r() * S, l = 34 + r() * 30, a = r() * 3
      wrapDraw(g, S, x, y, q * 2, () => {
        g.rotate(a)
        g.fillStyle = 'rgba(20,12,6,.45)'; g.beginPath(); g.ellipse(q * 0.2, q * 0.28, q * 1.12, q * 0.86, 0, 0, 7); g.fill()
        const gr = g.createRadialGradient(-q * 0.3, -q * 0.3, 0, 0, 0, q)
        gr.addColorStop(0, hsl(hue, sat * 0.7, l + 16)); gr.addColorStop(1, hsl(hue, sat, l - 12))
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, q, q * 0.74, 0, 0, 7); g.fill()
      })
    }
    return c
  },
  gravel: (r, S) => ground.dirt(r, S, [150, 138, 126], 5200, 28, 9),
  sand(r, S) {
    const [c, g] = canvas(S)
    fillNoise(g, S, (u, v) => {
      const w = fbm(u * 6, v * 6, 3, 6)
      const rip = Math.sin((v * 22 + w * 2.6 + Math.sin(u * 6.283) * 0.6) * 6.283) * 0.06
      const k = 0.94 + rip + fbm(u * 10 + 5, v * 10, 4, 10) * 0.22 + noise(u * 256, v * 256, 256) * 0.06
      return [214 * k, 150 * k, 96 * k]
    })
    for (let i = 0; i < 260; i++) {
      const q = r() ** 3 * 5 + 1, x = r() * S, y = r() * S
      wrapDraw(g, S, x, y, q * 2, () => { g.fillStyle = hsl(20, 30, 32 + r() * 26); g.beginPath(); g.ellipse(0, 0, q, q * 0.7, r() * 3, 0, 7); g.fill() })
    }
    return c
  },
  redrock: (r, S) => ground.dirt(r, S, [178, 108, 70], 1900, 18, 38),
  snow(r, S) {
    const [c, g] = canvas(S)
    fillNoise(g, S, (u, v) => {
      const k = 0.925 + fbm(u * 7, v * 7, 5, 7) * 0.16 + noise(u * 256, v * 256, 256) * 0.02
      return [232 * k, 240 * k, 252 * k]
    })
    return c
  },
  packed(r, S) {
    const [c, g] = canvas(S)
    fillNoise(g, S, (u, v) => {
      const line = Math.sin((u * 42 + fbm(u * 4, v * 4, 3, 4) * 0.35) * 6.283) * 0.055
      const k = 0.86 + line + fbm(u * 9, v * 9, 5, 9) * 0.2
      return [205 * k, 220 * k, 240 * k]
    })
    return c
  },
}
const cache = new Map()
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key) }

export const groundTex = (name) => memo('g' + name, () => {
  const c = ground[name](rng(name.length * 77 + 5), 1024)
  return { map: tex(c), normal: normalFrom(c, name === 'snow' ? 5 : name === 'packed' ? 4 : 2.4) }
})

/* ---------------- 纸卷外观：外表面 / 侧面 / 筒芯 ---------------- */
function sheetPaper(team) {
  const S = 512, [c, g] = canvas(S), [n, h] = canvas(S)
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S)
  h.fillStyle = '#888'; h.fillRect(0, 0, S, S)
  const r = rng(4 + team)
  // 压花：菱格 + 小爱心，像真的卫生纸
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const cx = (x + 0.5) * 64, cy = (y + 0.5) * 64
    for (const [q, fill] of [[h, '#d8d8d8'], [g, 'rgba(0,0,0,.10)']]) {
      q.save(); q.translate(cx, cy)
      if ((x + y) % 2) {
        q.fillStyle = fill; q.scale(0.8, 0.8); q.beginPath(); q.moveTo(0, 14)
        q.bezierCurveTo(-26, -4, -12, -24, 0, -10); q.bezierCurveTo(12, -24, 26, -4, 0, 14); q.fill()
      } else {
        q.strokeStyle = fill; q.lineWidth = 3; q.beginPath(); q.arc(0, 0, 15, 0, 7); q.stroke(); q.beginPath(); q.arc(0, 0, 6, 0, 7); q.stroke()
      }
      q.restore()
    }
  }
  for (const q of [g, h]) { // 菱形压线
    q.strokeStyle = q === g ? 'rgba(0,0,0,.09)' : '#4a4a4a'; q.lineWidth = 3; q.setLineDash([4, 5])
    for (let i = -8; i < 16; i++) { q.beginPath(); q.moveTo(i * 64, 0); q.lineTo(i * 64 + S, S); q.moveTo(i * 64 + S, 0); q.lineTo(i * 64, S); q.stroke() }
    q.setLineDash([])
  }
  for (let i = 0; i < 1400; i++) { // 纤维
    g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.06)`; g.lineWidth = 1
    const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 16 - 8, y + r() * 16 - 8); g.stroke()
  }
  for (const q of [g, h]) { // 撕线
    q.fillStyle = q === g ? 'rgba(0,0,0,.42)' : '#000'
    for (let x = 0; x < S; x += 14) q.fillRect(x, 0, 8, 4)
  }
  // 两侧白边，远看队色更挺
  g.fillStyle = 'rgba(255,255,255,.0)'
  return [c, n]
}
function sheetRoe(team) { // 寿司：外层裹满鱼籽
  const S = 512, [c, g] = canvas(S), [n, h] = canvas(S), r = rng(9 + team)
  g.fillStyle = team ? '#071c52' : '#5a0a04'; g.fillRect(0, 0, S, S)
  h.fillStyle = '#111'; h.fillRect(0, 0, S, S)
  const step = 15.06
  for (let j = 0; j < 34; j++) for (let i = 0; i < 34; i++) {
    const x = (i + (j % 2) / 2 + r() * 0.35) * step, y = (j + r() * 0.35) * step, q = 7 + r() * 2.5
    const hue = team ? 210 + r() * 14 : 4 + r() * 16
    wrapDraw(g, S, x, y, 12, () => {
      const gr = g.createRadialGradient(-q * 0.3, -q * 0.35, 0.5, 0, 0, q)
      gr.addColorStop(0, hsl(hue + 8, 95, 76)); gr.addColorStop(0.35, hsl(hue, 92, 50)); gr.addColorStop(1, hsl(hue - 4, 95, 25))
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill()
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(-q * 0.35, -q * 0.4, 1.3, 0, 7); g.fill()
    })
    wrapDraw(h, S, x, y, 12, () => {
      const gr = h.createRadialGradient(0, 0, 0, 0, 0, q); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#222')
      h.fillStyle = gr; h.beginPath(); h.arc(0, 0, q, 0, 7); h.fill()
    })
  }
  return [c, n]
}
function sheetCarpet(team) {
  const S = 1024, [c, g] = canvas(S), r = rng(31)
  const A = team ? '#123a86' : '#a5121c', B = team ? '#0a1f4e' : '#5c0912', C = '#e8cf96', D = team ? '#c9dcf2' : '#f0b8a0', E = team ? '#3f86d8' : '#d8452f'
  g.fillStyle = A; g.fillRect(0, 0, S, S)
  const star = (x, y, R, k, n = 8) => { g.fillStyle = k; g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i % 2 ? R * 0.58 : R, a = (i * Math.PI) / n; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } g.fill() }
  for (const y of [256, 768]) {
    star(512, y, 205, C); star(512, y, 190, B); star(512, y, 140, C, 12); star(512, y, 128, E, 12); star(512, y, 74, D); star(512, y, 40, B)
  }
  for (const [x, y] of [[512, 0], [512, 512], [512, 1024]]) { star(x, y, 86, C, 4); star(x, y, 72, B, 4); star(x, y, 34, E, 4) }
  for (let y = 0; y <= 1024; y += 128) for (const x of [268, 756]) { star(x, y, 46, C, 6); star(x, y, 37, y % 256 ? B : E, 6); star(x, y, 15, D, 4) }
  for (let i = 0; i < 120; i++) { const x = 230 + r() * 560, y = r() * S; star(x, y, 9, r() < 0.5 ? C : D, 4) }
  for (const [x, w] of [[0, 186], [838, 186]]) { // 两侧宽边
    g.fillStyle = B; g.fillRect(x, 0, w, S); g.fillStyle = C
    for (const q of [14, 40, 138, 164]) g.fillRect(x + q, 0, 8, S)
    for (let y = 32; y < S; y += 64) { star(x + 93, y, 31, C, 4); star(x + 93, y, 22, E, 4) }
  }
  for (let y = 0; y < S; y += 3) { g.fillStyle = `rgba(0,0,0,${0.1 + 0.08 * (y % 2)})`; g.fillRect(0, y, S, 1) }
  const img = g.getImageData(0, 0, S, S), d = img.data
  for (let i = 0; i < d.length; i += 4) { const k = 0.8 + r() * 0.36; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k }
  g.putImageData(img, 0, 0)
  return [c, c]
}
function sheetTape(team) {
  const S = 512, [c, g] = canvas(S), [n, h] = canvas(S), r = rng(77)
  g.fillStyle = team ? '#1257d8' : '#dd1420'; g.fillRect(0, 0, S, S)
  h.fillStyle = '#888'; h.fillRect(0, 0, S, S)
  for (let i = 0; i < 70; i++) { // 压出的气泡和纵向拉丝
    const x = r() * S, y = r() * S, q = 3 + r() * 15
    wrapDraw(g, S, x, y, 20, () => { g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.ellipse(0, 0, q, q * 1.8, 0, 0, 7); g.fill() })
    wrapDraw(h, S, x, y, 20, () => { h.fillStyle = '#aaa'; h.beginPath(); h.ellipse(0, 0, q, q * 1.6, 0, 0, 7); h.fill() })
  }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '900 86px Arial, sans-serif'; g.fillText('FRAGILE', 256, 128)
  g.font = '900 54px Arial, sans-serif'; g.fillText('▲  ▲  ▲', 256, 256)
  g.font = '900 86px Arial, sans-serif'; g.fillText('FRAGILE', 256, 384)
  for (const x of [22, 482]) g.fillRect(x, 0, 8, S)
  return [c, n]
}
/** 侧面：横向绕圈，纵向是一层层的纸边 */
function sideStrip(kind, team) {
  const W = 512, H = 512, [c, g] = canvas(W, H), [n, h] = canvas(W, H), r = rng(55 + team)
  const row = {
    paper: () => { const l = 74 + r() * 22; return hsl(team ? 213 : 356, team ? 82 : 84, l * 0.72 + 4) },
    sushi: (y) => { const q = (y / H * 4) % 1; return q < 0.1 ? '#10180e' : hsl(44, 24, 84 + r() * 12) },
    carpet: (y) => { const q = (y / H * 12) % 1; return q < 0.3 ? hsl(38, 30, 52 + r() * 14) : team ? hsl(216, 70, 20 + r() * 20) : hsl(355, 70, 20 + r() * 18) },
    tape: () => hsl(team ? 216 : 356, 84, 34 + r() * 16),
  }[kind]
  for (let y = 0; y < H; y++) {
    g.fillStyle = row(y); g.fillRect(0, y, W, 1)
    const v = (r() * 200 + 30) | 0; h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(0, y, W, 1)
  }
  if (kind === 'sushi') for (let i = 0; i < 1500; i++) { // 米粒
    const x = r() * W, y = r() * H
    if (((y / H * 4) % 1) < 0.14) continue
    const a = r() * 3
    wrapDraw(g, W, x, y, 14, () => { g.rotate(a); g.fillStyle = 'rgba(90,80,60,.35)'; g.beginPath(); g.ellipse(1, 2, 12, 6, 0, 0, 7); g.fill(); g.fillStyle = hsl(46, 30, 88 + r() * 9); g.beginPath(); g.ellipse(0, 0, 11, 5, 0, 0, 7); g.fill() })
    wrapDraw(h, W, x, y, 14, () => { h.rotate(a); h.fillStyle = '#eee'; h.beginPath(); h.ellipse(0, 0, 11, 5, 0, 0, 7); h.fill() })
  } else for (let i = 0; i < 260; i++) { // 松动翘起的纸边
    const y = (r() * H) | 0, x = r() * W, w = 30 + r() * 160
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.2)'; g.fillRect(x, y, w, 1 + r() * 2)
  }
  return [c, n]
}
function coreTex(kind, team) {
  const S = 512, [c, g] = canvas(S), r = rng(8)
  if (kind === 'sushi') { // 筒芯变成馅料
    fillNoise(g, S, (u, v) => {
      const k = 0.5 + 0.5 * Math.sin((v * 9 + fbm(u * 4, v * 4, 3, 4) * 1.4) * 6.283), w = k ** 5
      return team ? [lerp(56, 205, w), lerp(104, 226, w), lerp(196, 246, w)] : [lerp(240, 255, w), lerp(98, 205, w), lerp(54, 170, w)]
    })
  } else {
    fillNoise(g, S, (u, v) => { const k = 0.9 + fbm(u * 60, v * 9, 3) * 0.22 + noise(u * 256, v * 256) * 0.06; return [176 * k, 132 * k, 88 * k] })
    g.strokeStyle = 'rgba(70,40,18,.55)'; g.lineWidth = 4 // 纸筒的螺旋接缝
    for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256 + S, S); g.stroke() }
    g.strokeStyle = 'rgba(255,235,205,.35)'; g.lineWidth = 2
    for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 256 + 5, 0); g.lineTo(i * 256 + S + 5, S); g.stroke() }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,35,15' : '230,200,160'},.25)`; g.fillRect(r() * S, r() * S, 2 + r() * 14, 1.5) }
  }
  return c
}
const SHEET = { paper: sheetPaper, sushi: sheetRoe, carpet: sheetCarpet, tape: sheetTape }
export const skinTex = (kind, team) => memo('s' + kind + team, () => {
  const [a, n] = SHEET[kind](team), [s, sn] = sideStrip(kind, team), c = coreTex(kind, team)
  return {
    map: tex(a), normal: normalFrom(n, kind === 'carpet' ? 1.2 : 1.6),
    side: tex(s), sideNormal: normalFrom(sn, 1.3), core: tex(c), coreNormal: normalFrom(c, 1.5),
  }
})

/* ---------------- 植被贴片、粒子 ---------------- */
export const needleCard = (snow) => memo('needle' + snow, () => {
  const [c, g] = canvas(256), r = rng(12)
  g.lineCap = 'round'
  const twig = (x, y, a, L, depth) => {
    const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L
    g.strokeStyle = '#3a2a1a'; g.lineWidth = depth ? 2 : 4; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke()
    for (let i = 0; i < L * 1.5; i++) {
      const t = r(), px = lerp(x, ex, t), py = lerp(y, ey, t), q = a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.5), l = 9 + r() * 10
      g.strokeStyle = hsl(snow ? 150 : 105 + r() * 32, 28 + r() * 16, 13 + r() * 17); g.lineWidth = 1.6
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l); g.stroke()
    }
    if (!depth) for (let i = 1; i < 8; i++) { const t = i / 8; for (const k of [-1, 1]) twig(lerp(x, ex, t), lerp(y, ey, t), a + k * 0.75, L * 0.48 * (1.1 - t), 1) }
    if (snow) for (let i = 0; i < L * 0.5; i++) { const t = r(); g.fillStyle = 'rgba(244,249,255,.95)'; g.beginPath(); g.ellipse(lerp(x, ex, t) + r() * 8 - 4, lerp(y, ey, t) - 3, 4 + r() * 6, 3 + r() * 3, 0, 0, 7); g.fill() }
  }
  twig(128, 4, Math.PI / 2, 236, 0)
  return tex(c, { repeat: false })
})
export const leafCard = (kind) => memo('leaf' + kind, () => {
  const [c, g] = canvas(256), r = rng(21)
  for (let i = 0; i < 260; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, t = i / 260
    g.save(); g.translate(x, y); g.rotate(r() * 6.28)
    if (kind === 'sakura') {
      const q = 7 + r() * 5
      for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.fillStyle = hsl(342 + r() * 10, 72, 74 + t * 17); g.beginPath(); g.ellipse(q * 0.62, 0, q * 0.62, q * 0.42, 0, 0, 7); g.fill() }
      g.fillStyle = hsl(338, 70, 55); g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fill()
    } else { g.fillStyle = hsl(82 + r() * 24, 45, 16 + t * 24); g.beginPath(); g.ellipse(0, 0, 13, 6, 0, 0, 7); g.fill() }
    g.restore()
  }
  return tex(c, { repeat: false })
})
export const barkTex = () => memo('bark', () => {
  const [c, g] = canvas(256)
  fillNoise(g, 256, (u, v) => { const k = 0.7 + Math.abs(fbm(u * 24, v * 4, 4, 4)) * 1.1; return [84 * k, 64 * k, 48 * k] })
  return tex(c)
})
export const puffTex = () => memo('puff', () => {
  const S = 128, [c, g] = canvas(S), img = g.createImageData(S, S), d = img.data
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = Math.hypot(x - 64, y - 64) / 64, i = (y * S + x) * 4
    const a = clamp(1 - q + fbm(x * 0.045, y * 0.045, 4) * 0.75 * q) * clamp((1 - q) * 3)
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * a * 255
  }
  g.putImageData(img, 0, 0)
  return tex(c, { repeat: false })
})
export function textTex(draw, w, h) { const [c, g] = canvas(w, h); draw(g, w, h); return tex(c, { repeat: false }) }
