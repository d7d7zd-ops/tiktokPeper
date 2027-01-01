import * as THREE from 'three'

/* 小型 SDF 建模器：用平滑融合捏出有机体，再用 surface nets 取网格。 */
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
export const sphere = (x, y, z, cx, cy, cz, r, sx = 1, sy = 1, sz = 1) => {
  const m = Math.min(sx, sy, sz)
  return (Math.hypot((x - cx) / sx, (y - cy) / sy, (z - cz) / sz) - r) * m
}
export const limb = (x, y, z, a, b, r1, r2) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)))
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t)
}
export function meshSDF(f, min, max, res) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / res) + 1), [nx, ny, nz] = n
  const V = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(min[0] + i * res, min[1] + j * res, min[2] + k * res)
  const id = new Int32Array(V.length).fill(-1), P = [], I = []
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]]
  const c = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0
    for (let q = 0; q < 8; q++) { c[q] = V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q }
    if (m === 0 || m === 255) continue
    let x = 0, y = 0, z = 0, w = 0
    for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) {
      const t = c[a] / (c[a] - c[b])
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++
    }
    id[at(i, j, k)] = P.length / 3
    P.push(min[0] + (i + x / w) * res, min[1] + (j + y / w) * res, min[2] + (k + z / w) * res)
  }
  const quad = (a, b, c, d, flip) => flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d)
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[at(i, j, k)] < 0
    if (s !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s)
    if (s !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s)
    if (s !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s)
  }
  const N = new Float32Array(P.length), e = res * 0.5
  for (let q = 0; q < P.length; q += 3) {
    const [x, y, z] = [P[q], P[q + 1], P[q + 2]]
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), d = f(x, y, z + e) - f(x, y, z - e), l = 1 / (Math.hypot(a, b, d) || 1)
    N[q] = a * l; N[q + 1] = b * l; N[q + 2] = d * l
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  g.setIndex(I)
  return g
}
