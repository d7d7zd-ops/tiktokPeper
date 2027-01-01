import * as THREE from 'three'
import { clamp, damp, lerp, smooth } from './util.js'
import { RACE } from './config.js'
import { baseY, centerX, groundY, heading } from './world/track.js'

/* 导播。机位全用赛道坐标（前后 ds / 左右 du / 高 h）描述，平滑后再落到世界里。 */
const SHOT = {
  front: { ds: 35, du: 10, h: 12.5, ls: -16, lu: -4.4, lh: 5, fov: 57 },
  frontR: { ds: 35, du: -10, h: 12.5, ls: -16, lu: 4.4, lh: 5, fov: 57 },
  low: { ds: 27, du: 4, h: -1.6, ls: -4, lu: 0, lh: 5.2, fov: 68 },
  high: { ds: 28, du: -6, h: 27, ls: -22, lu: 0, lh: 0, fov: 56 },
  rear: { ds: -27, du: 4, h: 15, ls: 22, lu: 0, lh: 0, fov: 62 },
}
/** 终点固定机位：架在马桶圈下方，看两卷纸冲过来 */
const FIN = { from: RACE.length - 95, s: RACE.length + 50, u: 7, h: 4.5 }
export class Director {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(58, 9 / 16, 0.5, 3200)
    this.c = { ...SHOT.front }; this.fs = 0; this.fu = 0; this.shake = 0; this.name = 'front'; this.hold = 9; this.focusT = null; this.time = 0
    this.look = new THREE.Vector3(); this.focus = new THREE.Vector3(); this.yaw = 0
  }
  cut(name, hold, team = null, snap = true) { this.name = name; this.hold = hold; this.focusT = team; if (snap) { const s = SHOT[name]; if (s) Object.assign(this.c, s); this.snap = true } }
  kick(p) { this.shake = Math.min(1.5, this.shake + p) }
  reset(race) { this.fs = 0; this.fu = 0; this.snap = true; this.cut('front', 12) }
  update(race, dt, phase) {
    this.time += dt
    const [a, b] = race.teams, lead = a.s >= b.s ? a : b, back = lead === a ? b : a, gap = lead.s - back.s
    this.hold -= dt
    const closeFinish = lead.s > RACE.length - 230
    if (this.hold <= 0 && phase === 'race') {
      if (closeFinish || this.name !== 'front' && this.name !== 'frontR') this.cut(Math.random() < 0.5 ? 'front' : 'frontR', 13 + Math.random() * 6)
      else { const o = gap > 26 ? ['high', 'high', 'rear'] : ['low', 'high', 'rear', 'low', 'frontR']; this.cut(o[(Math.random() * o.length) | 0], 4.2) }
    }
    const T = this.focusT === null ? null : race.teams[this.focusT]
    const s = T ? T.s : lerp(lead.s, (a.s + b.s) / 2, smooth(30, 8, gap) * 0.8), u = T ? T.u * 0.9 : lerp(lead.u * 0.55, 0, smooth(25, 8, gap))
    const k = this.snap ? 1e3 : 4
    this.fs = this.snap ? s : Math.abs(s - this.fs) > 60 ? s : this.fs + lead.v * dt + (s - this.fs - lead.v * dt) * (1 - Math.exp(-3 * dt))
    this.fu = damp(this.fu, u, k, dt)
    const S = SHOT[this.name] || SHOT.front, c = this.c, rate = this.snap ? 1e3 : 2.4, spread = T ? 0 : clamp((gap - 9) / 50)
    const tight = T ? 0.8 : 1, grow = Math.max(a.grow, b.grow) - 1
    const sway = Math.sin(this.time * 0.33) * 2.2
    const want = { ds: S.ds * tight * (1 + grow * 0.35), du: S.du + sway, h: S.h + spread * 13 + grow * 4, ls: S.ls - (S.ds > 0 ? spread * 16 : -spread * 6), lu: S.lu, lh: S.lh + grow * 3 - spread * 1.5, fov: S.fov + clamp((lead.v - 16) / 12) * 5 }
    if (phase === 'results' && this.win) Object.assign(want, { ds: 31, du: 4 + Math.sin(this.time * 0.5) * 9, h: 5, ls: 0, lu: 0, lh: 3.4, fov: 54 })
    if (phase === 'intro') Object.assign(want, { ds: 38 - 5 * smooth(0, 8, race.t), du: -12 * Math.cos(race.t * 0.3), h: 1.5, ls: 0, lu: 0, lh: 5.4, fov: 56 })
    for (const q in want) c[q] = damp(c[q], want[q], rate, dt)
    this.snap = false
    const yb = baseY(this.fs), h = this.yaw = damp(this.yaw, heading(this.fs), 5, dt)
    const fin = phase === 'race' && lead.s > FIN.from
    if (fin !== this.fin) { this.fin = fin; if (fin) this.finFov = 30 }
    const P = (ds, du, hh, out) => { const z = this.fs + ds * Math.cos(h) - du * Math.sin(h); return out.set(centerX(this.fs) + ds * Math.sin(h) + (du + this.fu) * Math.cos(h), yb + hh, z) }
    const cam = this.cam
    P(c.ds, c.du, c.h, cam.position); P(c.ls, c.lu, c.lh, this.look); P(0, 0, 0, this.focus)
    if (fin) { // 固定机位，慢慢推近
      const fh = heading(FIN.s)
      cam.position.set(centerX(FIN.s) + FIN.u * Math.cos(fh), groundY(centerX(FIN.s) + FIN.u, FIN.s) + FIN.h, FIN.s - FIN.u * Math.sin(fh))
      this.look.set(centerX(RACE.length), baseY(RACE.length) + 8.5, RACE.length); c.fov = this.finFov = damp(this.finFov, 50, 0.5, dt)
      this.focus.set(centerX(lead.s), baseY(lead.s), lead.s)
    }
    cam.position.y = Math.max(cam.position.y, groundY(cam.position.x, cam.position.z) + 1.3)
    this.shake = damp(this.shake, 0, 5, dt)
    const q = this.shake * 0.42 + clamp((lead.v - 17) / 12) * 0.035, t = this.time * 31
    cam.position.x += Math.sin(t) * q; cam.position.y += Math.sin(t * 1.37 + 1) * q
    cam.fov = c.fov; cam.updateProjectionMatrix(); cam.lookAt(this.look)
    cam.rotation.z += Math.sin(t * 0.8) * q * 0.02
    cam.updateMatrixWorld()
  }
}
