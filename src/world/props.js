import * as THREE from 'three'
import { RACE, TEAM } from '../config.js'
import { damp, rng } from '../util.js'
import { baseY, groundY, heading, roadY, toWorld } from './track.js'
import { textTex } from './textures.js'

const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o })
const M = {
  hay: std('#c9a043', { roughness: 1 }), rope: std('#7a5a24'), orange: std('#ff5a12', { roughness: 0.5 }), white: std('#f4f4f0', { roughness: 0.5 }), black: std('#1b1b1b'),
  wood: std('#9a6a3c', { roughness: 0.85 }), dark: std('#5e3d20'), teal: std('#1f8f8a', { roughness: 0.45 }), roof: std('#dfe8e6', { roughness: 0.4 }), snow: std('#f5f9ff', { roughness: 0.8 }),
  carrot: std('#f07818'), coal: std('#15161a'), melon: std('#2f7a33', { roughness: 0.35 }), stripe: std('#8cc45a', { roughness: 0.35 }), flesh: std('#e8313c', { roughness: 0.4 }), clay: std('#b5623a', { roughness: 0.7 }), iron: std('#3a3d42', { metalness: 0.8, roughness: 0.4 }), red: std('#c8202b'),
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n), sph = (r) => new THREE.SphereGeometry(r, 22, 16)
// 每种道具 = 一组零件；被撞时零件各飞各的
const BUILD = {
  hay: (p) => { for (const [x, y] of [[-1, 0.6], [1, 0.6], [0, 1.8]]) { p(box(1.9, 1.15, 1.2), M.hay, x, y, 0); p(box(0.06, 1.18, 1.23), M.rope, x - 0.45, y, 0); p(box(0.06, 1.18, 1.23), M.rope, x + 0.45, y, 0) } },
  cone: (p) => { for (const x of [-1.5, 0, 1.5]) { p(box(0.95, 0.09, 0.95), M.orange, x, 0.05, 0); p(cyl(0.07, 0.36, 1.35), M.orange, x, 0.75, 0); p(cyl(0.19, 0.26, 0.3), M.white, x, 0.85, 0) } },
  fence: (p) => { for (const x of [-1.7, 0, 1.7]) p(box(0.22, 1.8, 0.22), M.dark, x, 0.9, 0); for (const y of [0.6, 1.35]) { p(box(1.9, 0.26, 0.1), M.wood, -0.95, y, 0.15); p(box(1.9, 0.26, 0.1), M.wood, 0.95, y, 0.15) } },
  crate: (p) => { for (const [x, y, z] of [[-0.8, 0.7, 0], [0.8, 0.7, 0.1], [0, 2.1, 0]]) { p(box(1.35, 1.35, 1.35), M.wood, x, y, z); for (const k of [-0.62, 0.62]) p(box(1.45, 0.16, 1.45), M.dark, x, y + k, z) } },
  barrel: (p) => { for (const [x, y] of [[-0.85, 0.85], [0.85, 0.85], [0, 2.5]]) { p(new THREE.LatheGeometry([[0, -0.8], [0.58, -0.8], [0.74, 0], [0.58, 0.8], [0, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)), 20), M.wood, x, y, 0); for (const k of [-0.5, 0.5]) p(cyl(0.7, 0.7, 0.12, 20), M.iron, x, y + k, 0) } },
  melon: (p) => { p(box(3.4, 0.2, 1.5), M.wood, 0, 1.0, 0); for (const x of [-1.5, 1.5]) p(box(0.16, 1, 1.3), M.dark, x, 0.5, 0); for (let i = 0; i < 5; i++) { p(sph(0.42), i % 2 ? M.melon : M.stripe, -1.25 + i * 0.62, 1.5, (i % 2) * 0.35 - 0.15); } p(sph(0.38), M.flesh, 0, 2.2, 0) },
  pot: (p) => { for (const [x, s] of [[-1.3, 1], [0.1, 1.35], [1.5, 0.9]]) p(new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.62, 0.55], [0.55, 1], [0.24, 1.3], [0.34, 1.5], [0.2, 1.5]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 22), M.clay, x, 0, 0) },
  snowman: (p) => { p(sph(1), M.snow, 0, 0.85, 0); p(sph(0.72), M.snow, 0, 2.15, 0); p(sph(0.5), M.snow, 0, 3.15, 0); p(new THREE.ConeGeometry(0.09, 0.6, 10).rotateX(Math.PI / 2), M.carrot, 0, 3.15, 0.7); for (const x of [-0.17, 0.17]) p(sph(0.06), M.coal, x, 3.3, 0.45); p(cyl(0.36, 0.36, 0.55), M.black, 0, 3.8, 0); p(cyl(0.58, 0.58, 0.07), M.black, 0, 3.55, 0); p(new THREE.TorusGeometry(0.5, 0.13, 8, 20).rotateX(Math.PI / 2), M.red, 0, 2.72, 0) },
  toilet: (p) => { // 移动厕所：里面当然没纸
    p(box(2, 0.25, 2), M.black, 0, 0.12, 0); p(box(0.1, 3.6, 1.9), M.teal, -0.95, 2, 0); p(box(0.1, 3.6, 1.9), M.teal, 0.95, 2, 0); p(box(1.9, 3.6, 0.1), M.teal, 0, 2, -0.9)
    p(box(1.6, 3.2, 0.1), M.roof, 0, 1.85, 0.92); p(box(2.1, 0.28, 2.1), M.roof, 0, 3.9, 0); p(box(0.5, 0.18, 0.06), M.red, 0.35, 2.3, 1.0); p(new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.3, 0.3], [0.5, 0.75], [0.42, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)), 20), M.white, 0, 0.25, -0.2)
  },
}
/** 路上的倒霉摆件：纯喜剧效果，不影响公平 */
export class Smashables {
  constructor(scene, fx) {
    this.fx = fx; this.scene = scene; this.live = []; this.pool = {}; this.w = { x: 0, z: 0 }; this.v = new THREE.Vector3()
  }
  make(kind) {
    const root = new THREE.Group(), parts = []
    BUILD[kind]((g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.position.set(x, y, z); root.add(q); parts.push({ m: q, x, y, z, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0 }) })
    root.scale.setScalar(1.15); this.scene.add(root)
    return { kind, root, parts }
  }
  reset(theme, seed) {
    for (const o of this.live) this.free(o)
    this.live = []; this.kinds = theme.props; this.r = rng(seed * 31 + 5); this.next = 120
  }
  free(o) { o.root.visible = false; (this.pool[o.kind] ||= []).push(o) }
  update(race, dt, onHit, cam) {
    const lead = Math.max(race.teams[0].s, race.teams[1].s), tail = Math.min(race.teams[0].s, race.teams[1].s)
    while (this.next < lead + 210 && this.next < RACE.length - 60) {
      const kind = this.kinds[(this.r() * this.kinds.length) | 0], o = this.pool[kind]?.pop() || this.make(kind)
      o.s = this.next; o.u = (this.r() < 0.5 ? -1 : 1) * (RACE.lane + (this.r() - 0.5) * 2); o.hit = 0
      for (const p of o.parts) { p.m.position.set(p.x, p.y, p.z); p.m.rotation.set(0, 0, 0); p.m.visible = true }
      toWorld(o.s, o.u, this.w); o.root.position.set(this.w.x, groundY(this.w.x, this.w.z), this.w.z); o.root.rotation.y = heading(o.s) + (this.r() - 0.5) * 0.6; o.root.visible = true
      this.live.push(o); this.next += 22 + this.r() * 40
    }
    this.live = this.live.filter((o) => {
      if (!o.hit) {
        for (const a of race.teams) if (Math.abs(a.s - o.s) < a.r * 0.8 && Math.abs(a.u - o.u) < 3.7 * a.grow + 1 && a.y - a.r < roadY(a.s) + 2.6) {
          o.hit = 1e-3
          const c = Math.cos(-o.root.rotation.y), s = Math.sin(-o.root.rotation.y)
          for (const p of o.parts) { const vx = (Math.random() - 0.5) * 17, vz = a.v * (0.45 + Math.random() * 0.65); p.vx = c * vx + s * vz; p.vz = -s * vx + c * vz; p.vy = 5 + Math.random() * 11; p.wx = (Math.random() - 0.3) * 14; p.wz = (Math.random() - 0.5) * 14 }
          this.v.copy(o.root.position)
          for (let i = 0; i < 9; i++) this.fx.dust(this.v.x + (Math.random() - 0.5) * 3, this.v.y + 1 + Math.random(), this.v.z, (Math.random() - 0.5) * 8, 3, a.v * 0.5, 2.6, 1.2, 0.5)
          onHit(o.kind, a.i)
          break
        }
      } else {
        o.hit += dt
        for (const p of o.parts) {
          const m = p.m.position
          p.vy -= 20 * dt; m.x += p.vx * dt; m.y += p.vy * dt; m.z += p.vz * dt
          this.v.copy(m).applyMatrix4(o.root.matrixWorld)
          const g = (groundY(this.v.x, this.v.z) + 0.3 - this.v.y)
          if (g > 0) { m.y += g; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.7; p.vz *= 0.72; p.wx *= 0.6; p.wz *= 0.6 }
          p.m.visible = this.v.distanceTo(cam) > 12 // 别糊到镜头上
          p.m.rotation.x += p.wx * dt; p.m.rotation.z += p.wz * dt
        }
      }
      if (o.hit > 4.5 || o.s < tail - 90) { this.free(o); return false }
      return true
    })
  }
}

/** 起点闸门、里程牌、终点的巨型马桶圈 */
export class Gates {
  constructor(scene) {
    this.start = new THREE.Group(); this.finish = new THREE.Group(); this.signs = []
    scene.add(this.start, this.finish)
    const S = (p, g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; p.add(q); return q }
    // 终点：陶瓷马桶圈，纸卷从圈里穿过去
    const china = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }), gold = new THREE.MeshStandardMaterial({ color: '#f2b63a', metalness: 1, roughness: 0.22 })
    const ring = (rx, ry, w, d) => {
      const s = new THREE.Shape().absellipse(0, 0, rx, ry, 0, Math.PI * 2), h = new THREE.Path().absellipse(0, -ry * 0.03, rx - w, ry - w * 1.05, 0, Math.PI * 2); s.holes.push(h)
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.9, bevelThickness: 0.9, bevelSegments: 8, curveSegments: 72 }).translate(0, 0, -d / 2)
    }
    S(this.finish, ring(16.5, 15, 3.1, 0.8), china, 0, 11.5, 0)
    S(this.finish, new THREE.TorusGeometry(1, 0.03, 10, 90).scale(13.2, 11.7, 8), gold, 0, 11.1, 1)
    for (const x of [-5, 5]) S(this.finish, new THREE.CylinderGeometry(0.8, 0.8, 3, 24).rotateZ(Math.PI / 2), gold, x, 25.6, -2)
    const ban = (w, h, draw) => new THREE.MeshStandardMaterial({ map: textTex(draw, w, h), side: THREE.DoubleSide, roughness: 0.7 })
    const check = (g, x0, y0, w, h, n) => { for (let y = 0; y < h / n; y++) for (let x = 0; x < w / n; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x0 + x * n, y0 + y * n, n, n) } }
    S(this.finish, new THREE.PlaneGeometry(17, 3.4, 20, 1), ban(1280, 256, (g, w, h) => { g.fillStyle = '#ffc52e'; g.fillRect(0, 0, w, h); check(g, 0, 0, w, 32, 32); check(g, 0, h - 32, w, 32, 32); g.fillStyle = '#16181d'; g.font = '900 170px Arial Black,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINISH', w / 2, h / 2 + 8) }), 0, 20.2, 2.2)
    this.line = S(this.finish, new THREE.PlaneGeometry(27, 5).rotateX(-Math.PI / 2), ban(864, 160, (g, w, h) => check(g, 0, 0, w, h, 32)), 0, 0.14, 0); this.line.castShadow = false
    // 起点
    for (const x of [-12.5, 12.5]) { S(this.start, new THREE.CylinderGeometry(0.5, 0.6, 17, 16), M.white, x, 7.5, 0); S(this.start, new THREE.SphereGeometry(0.95, 20, 16), gold, x, 16.4, 0) }
    S(this.start, new THREE.PlaneGeometry(25, 4), ban(1600, 256, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, TEAM[0].hex); q.addColorStop(0.497, TEAM[0].hex); q.addColorStop(0.503, TEAM[1].hex); q.addColorStop(1, TEAM[1].hex); g.fillStyle = q; g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'; g.font = '900 190px Arial Black,Arial,sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('1', w * 0.2, h / 2 + 10); g.fillText('2', w * 0.8, h / 2 + 10); g.fillText('START', w / 2, h / 2 + 10)
    }), 0, 14, 0)
    for (let k = 1; k <= 5; k++) {
      const s = new THREE.Group(), left = RACE.length - k * 500
      // 里程牌立在路两侧，不挡镜头
      const face = ban(700, 260, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#16181d'; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = '#ffc52e'; g.font = '900 150px Arial Black,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k * 500 + ' m', w / 2, h / 2 + 8) })
      for (const x of [-16.5, 16.5]) { for (const q of [-2.4, 2.4]) S(s, new THREE.CylinderGeometry(0.14, 0.18, 7, 10), M.iron, x + q, 2.5, -0.12); S(s, new THREE.PlaneGeometry(6.6, 2.5), face, x, 5, 0).rotation.y = -Math.sign(x) * 0.25 }
      scene.add(s); this.signs.push([s, left])
    }
  }
  place() {
    const w = { x: 0, z: 0 }
    for (const [g, s] of [[this.start, -9], [this.finish, RACE.length], ...this.signs]) { toWorld(s, 0, w); g.position.set(w.x, roadY(s), w.z); g.rotation.y = heading(s) }
    this.line.rotation.x = 0.21
  }
  update(s) { this.start.visible = s < 260; this.finish.visible = s > RACE.length - 420; for (const [g, at] of this.signs) g.visible = Math.abs(s - at) < 260 }
}
