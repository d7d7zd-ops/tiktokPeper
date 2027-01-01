import * as THREE from 'three'
import { clamp, damp, smooth } from '../util.js'
import { RACE } from '../config.js'
import { heading, roadY, toWorld } from '../world/track.js'
import { skinTex } from '../world/textures.js'

const DS = 0.8, N = 380, X = 7 // 约 300 米长的纸带
/** 铺在山上的长纸带：按滚过的里程采样，近处还在飘，远处落平；被对面卷走的段落会消失。 */
export class Ribbon {
  constructor(scene, team) {
    this.team = team
    this.ring = Array.from({ length: N }, () => ({ i: -1, x: 0, z: 0, y: 0, g: 0, c: 1, s: 0, live: 0, w: 1, age: 0 }))
    const g = this.geo = new THREE.BufferGeometry(), I = []
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['aL', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * X * s), s))
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < X - 1; i++) { const q = j * X + i; I.push(q, q + 1, q + X, q + 1, q + X + 1, q + X) }
    g.setIndex(I)
    this.mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
    this.mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL;varying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=aL;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(vL<.45+.12*sin(vMapUv.x*43.)+.08*sin(vMapUv.x*97.))discard;') // 撕口是锯齿状的
    }
    this.mesh = new THREE.Mesh(g, this.mat)
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    scene.add(this.mesh)
    this.reset()
  }
  reset() { for (const p of this.ring) p.i = -1; this.head = -1; this.mesh.visible = false }
  skin(kind) {
    const t = skinTex(kind, this.team.index)
    Object.assign(this.mat, { map: t.map, normalMap: t.normal, roughness: kind === 'tape' ? 0.25 : kind === 'sushi' ? 0.4 : 0.95, clearcoat: kind === 'tape' ? 0.8 : 0 })
    this.mat.color.set(kind === 'paper' ? this.team.paper : '#fff')
    // 薄纸透光
    this.mat.emissive.set(kind === 'paper' ? this.team.paper : '#000'); this.mat.emissiveIntensity = 0.1
    this.mat.needsUpdate = true
    this.stiff = kind === 'paper' || kind === 'tape' ? 1 : 0.35
    this.uvLen = kind === 'carpet' ? 14 : kind === 'sushi' ? 5.5 : kind === 'tape' ? 6.5 : 3.2
  }
  /** 对面从 s0 到 s1 把纸卷走 */
  cut(s0, s1) { for (const p of this.ring) if (p.i >= 0 && p.s >= s0 && p.s <= s1) p.live = 0 }
  update(a, dt, t, wind) {
    const now = Math.floor(a.s / DS), w = { x: 0, z: 0 }
    const live = a.mode === 'roll' && a.stealT <= 0 && a.s > 0.5 ? 1 : 0
    for (let i = Math.max(this.head + 1, now - N + 2); i <= now; i++) {
      const p = this.ring[i % N], s = i * DS
      toWorld(s, a.u, w)
      const h = heading(s)
      p.i = i; p.s = s; p.x = w.x; p.z = w.z; p.g = roadY(s); p.y = a.y - a.r; p.c = Math.cos(h); p.sn = -Math.sin(h); p.live = live; p.w = RACE.width * (1 + (a.grow - 1) * 0.55) * 0.97; p.vy = 0
    }
    this.head = Math.max(this.head, now)
    if (this.head < 2) return
    this.mesh.visible = true
    const P = this.geo.attributes.position.array, NN = this.geo.attributes.normal.array, T = this.geo.attributes.uv.array, L = this.geo.attributes.aL.array
    const lo = Math.max(0, this.head - N + 2)
    let p3 = 0, p2 = 0, p1 = 0
    for (let j = 0; j < N; j++) {
      const i = Math.max(lo, this.head - j), first = j === 0, p = this.ring[i % N], ok = p.i === i && this.head - j >= lo
      if (!ok) { for (let k = 0; k < X; k++) { P[p3] = p.x; P[p3 + 1] = p.y - 50; P[p3 + 2] = p.z; NN[p3 + 1] = 1; L[p1++] = 0; p3 += 3; p2 += 2 } continue }
      p.y = Math.max(p.g, p.y - dt * 7)
      const d = a.s - p.s
      // 刚离开纸卷的一段被气流掀得最高
      const near = smooth(0, 9, d), fl = near * (0.12 + this.stiff * (1.5 * Math.exp(-d / 22) + 0.35 * Math.exp(-d / 90))) * (0.8 + wind * 0.7)
      let px = p.x, pz = p.z
      if (first) { toWorld(a.s, a.u, w); px = w.x; pz = w.z }
      for (let k = 0; k < X; k++) {
        const v = (k / (X - 1)) * 2 - 1, q = p.s * 0.52 + v * 0.8
        const w1 = Math.sin(q - t * 5.2), w2 = Math.sin(p.s * 0.23 + 1.7 * v + t * 2.3), lift = (0.5 + 0.5 * w1) * 0.65 + (0.5 + 0.5 * w2) * 0.5
        const curl = 0.1 * v * v * (0.6 + 0.4 * Math.sin(p.s * 0.9))
        const off = (v * p.w) / 2 + w2 * fl * 0.35
        P[p3] = px + p.c * off; P[p3 + 1] = p.y + 0.15 + lift * fl + curl; P[p3 + 2] = pz + p.sn * off
        T[p2] = k / (X - 1); T[p2 + 1] = -p.s / this.uvLen; L[p1++] = p.live
        p3 += 3; p2 += 2
      }
    }
    // 由相邻点差分出法线
    for (let j = 0; j < N; j++) for (let k = 0; k < X; k++) {
      const q = (j * X + k) * 3, l = (j * X + Math.max(0, k - 1)) * 3, r = (j * X + Math.min(X - 1, k + 1)) * 3, u = (Math.max(0, j - 1) * X + k) * 3, d = (Math.min(N - 1, j + 1) * X + k) * 3
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2]
      let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax
      const m = Math.hypot(nx, ny, nz) || 1, f = ny < 0 ? -1 : 1
      NN[q] = (f * nx) / m; NN[q + 1] = (f * ny) / m || 1; NN[q + 2] = (f * nz) / m
    }
    for (const k of ['position', 'normal', 'uv', 'aL']) this.geo.attributes[k].needsUpdate = true
  }
}
