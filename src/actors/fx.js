import * as THREE from 'three'
import { baseY, groundY } from '../world/track.js'
import { puffTex } from '../world/textures.js'

const R = () => Math.random(), S = () => Math.random() * 2 - 1

/** 飞舞的纸片：逐片受阻力翻滚飘落，落地停留一会儿再回收 */
class Sheets {
  constructor(scene, cap) {
    this.cap = cap; this.next = 0
    const g = new THREE.PlaneGeometry(1, 1, 4, 3), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3) * 0.16 + p.getY(i) ** 2 * 0.3)
    g.computeVertexNormals()
    this.mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 })
    this.mesh = new THREE.InstancedMesh(g, this.mat, cap)
    this.mesh.frustumCulled = false; this.mesh.castShadow = true
    this.p = Array.from({ length: cap }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, b: 0, c: 0, wa: 0, wb: 0, s: 1, drag: 1.4, g: 5 }))
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3()
    this.col = new THREE.Color(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < cap; i++) { this.mesh.setMatrixAt(i, this.zero); this.mesh.setColorAt(i, this.col) }
    scene.add(this.mesh)
  }
  add(o, color) {
    const i = this.next; this.next = (i + 1) % this.cap
    Object.assign(this.p[i], { a: R() * 6, b: R() * 6, c: R() * 6, wa: S() * 9, wb: S() * 9, drag: 1.4, g: 5, h: 0.75, still: false }, o)
    this.mesh.setColorAt(i, this.col.set(color)); this.mesh.instanceColor.needsUpdate = true
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      const p = this.p[i]
      if (p.life <= 0) continue
      p.life -= dt
      if (p.life <= 0) { this.mesh.setMatrixAt(i, this.zero); continue }
      if (!p.still) {
        const k = Math.exp(-p.drag * dt)
        p.vx = p.vx * k + Math.sin(p.a * 1.3) * dt * 7; p.vz *= k; p.vy = p.vy * k - p.g * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.wa * dt; p.b += p.wb * dt
        const g = groundY(p.x, p.z) + 0.08
        if (p.y < g) { p.y = g; p.still = true; p.a = 1.57 + S() * 0.15; p.b = 0 }
      }
      const s = p.s * Math.min(1, p.life * 2)
      this.M.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.a, p.b, p.c)), this.sc.set(s, s * p.h, s))
      this.mesh.setMatrixAt(i, this.M)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
/** 软粒子：扬尘、雪雾、风线 */
class Puffs {
  constructor(scene, cap) {
    this.cap = cap; this.next = 0
    const g = this.g = new THREE.BufferGeometry()
    this.pos = new Float32Array(cap * 3).fill(-9999); this.dat = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(this.dat, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.col, 3))
    this.p = Array.from({ length: cap }, () => ({ life: 0 }))
    this.uni = { uMap: { value: puffTex() }, uH: { value: 1000 } }
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uni,
      vertexShader: 'attribute vec3 aD,aC;uniform float uH;varying vec3 vC;varying vec2 vA;void main(){vC=aC;vA=vec2(aD.y,aD.z);vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(aD.x*uH*projectionMatrix[1][1]/-m.z*.5,420.);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform sampler2D uMap;varying vec3 vC;varying vec2 vA;void main(){vec2 p=gl_PointCoord-.5;float c=cos(vA.y),s=sin(vA.y);p=mat2(c,s,-s,c)*p+.5;float a=texture2D(uMap,p).a*vA.x;if(a<.004)discard;gl_FragColor=vec4(vC*(.75+.5*(1.-gl_PointCoord.y)),a);}',
    })
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5
    scene.add(this.mesh); this.c = new THREE.Color()
  }
  add(o, color) {
    const i = this.next; this.next = (i + 1) % this.cap
    const p = this.p[i] = { life: 1, max: 1, s0: 1, s1: 3, alpha: 0.5, rot: R() * 6, wr: S(), drag: 1.5, g: -0.4, vx: 0, vy: 0, vz: 0, ...o }
    p.max = p.life; (color.isColor ? this.c.copy(color) : this.c.set(color)).toArray(this.col, i * 3); this.g.attributes.aC.needsUpdate = true
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      const p = this.p[i]
      if (!(p.life > 0)) { this.pos[i * 3 + 1] = -9999; continue }
      p.life -= dt
      const k = Math.exp(-p.drag * dt), t = 1 - p.life / p.max
      p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.wr * dt
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z
      this.dat[i * 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t); this.dat[i * 3 + 1] = p.alpha * Math.min(1, t * 8) * (1 - t); this.dat[i * 3 + 2] = p.rot
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.aD.needsUpdate = true
  }
}

const SHRED = {
  paper: [['#ff4a57', '#e8192c', '#ffb3b8'], ['#3f8bff', '#1467e6', '#b3d2ff']], sushi: [['#ff5a3c', '#f5f0e4', '#f5f0e4'], ['#3f7bff', '#f5f0e4', '#f5f0e4']],
  carpet: [['#a5121c', '#e8cf96', '#d8452f'], ['#123a86', '#e8cf96', '#3f86d8']], tape: [['#dd1420', '#ff6a70', '#ffffff'], ['#1257d8', '#6aa4ff', '#ffffff']],
}
export class FX {
  constructor(scene) {
    this.sheets = new Sheets(scene, 520); this.puffs = new Puffs(scene, 320); this.scene = scene
    this.carry = {}
  }
  theme(t) { this.t = t; this.cols = SHRED[t.skin] }
  /** 按速率发射，小数部分累积到下一帧 */
  rate(key, n, fn) { let c = (this.carry[key] || 0) + n; while (c >= 1) { c--; fn() } this.carry[key] = c }
  color(k) { const c = this.cols[k]; return c[(R() * c.length) | 0] }
  shreds(k, v, speed, n) {
    this.rate('s' + k, n, () => this.sheets.add({ x: v.x + S() * 1.6, y: v.y + S(), z: v.z, vx: (R() < 0.5 ? -1 : 1) * (4 + R() * 10), vy: 1 + R() * 7, vz: speed + 1 + R() * 7, s: 0.25 + R() * 0.5, life: 2.2 + R() * 2 }, this.color(k)))
  }
  burst(k, v, speed, n, power = 1) {
    for (let i = 0; i < n; i++) this.sheets.add({ x: v.x + S() * 3, y: v.y + S() * 2, z: v.z + S() * 2, vx: S() * 13 * power, vy: (4 + R() * 13) * power, vz: speed + S() * 9 * power, s: 0.4 + R() * 1.1, life: 2.4 + R() * 2.5 }, this.color(k))
  }
  /** 赢家的彩带：纸片 + 金色 */
  confetti(v, k) {
    for (let i = 0; i < 9; i++) this.sheets.add({ x: v.x + S() * 15, y: v.y + 11 + R() * 9, z: v.z + S() * 13, vx: S() * 4, vy: R() * 3, vz: S() * 4, s: 0.3 + R() * 0.4, life: 5, drag: 1.9, g: 4.4 }, R() < 0.4 ? '#ffc93c' : R() < 0.5 ? '#ffffff' : this.cols[k][0])
  }
  dust(x, y, z, vx, vy, vz, size, life, alpha = 0.4) { this.puffs.add({ x, y, z, vx, vy, vz, s0: size * 0.5, s1: size * 2.3, life, alpha }, this.t.dust) }
  ring(v, power) { const n = 14 + power * 22; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.dust(v.x + Math.cos(a) * 3, v.y + 0.5, v.z + Math.sin(a) * 3, Math.cos(a) * 15 * power, 2 + R() * 3, Math.sin(a) * 15 * power, 2 + power * 2, 1.1 + R() * 0.6, 0.5) } }
  /** 持续效果：滚动扬尘、掉落碎纸、顺风线、花瓣/飘雪 */
  trail(k, a, pos, ground, dt) {
    const v = a.v
    if (a.air || v < 2) return
    const w = 3.4 * (a.mode === 'core' ? 0.4 : a.grow)
    this.rate('d' + k, dt * v * (a.giantT > 0 ? 1.7 : 0.75), () => this.dust(pos.x + S() * w, ground + 0.4, pos.z - 1.5 + S(), S() * 3.5, 1.5 + R() * 3, v * 0.3, 1.8 * a.grow, 1 + R() * 0.8, 0.34))
    if (a.mode === 'roll') this.rate('p' + k, dt * (1.2 + Math.max(0, v - 18) * 1.3), () => this.sheets.add({ x: pos.x + S() * 3.4, y: pos.y + a.r * 0.7, z: pos.z - a.r * 0.6, vx: S() * 5, vy: 3 + R() * 6, vz: v * 0.4, s: 0.7 + R() * 0.6, life: 4 }, this.cols[k][0]))
    if (a.wind > 0.12) this.rate('w' + k, dt * 26 * Math.min(1, a.wind), () => this.puffs.add({ x: pos.x + S() * 6, y: pos.y + S() * 5, z: pos.z - 9 - R() * 9, vx: 0, vy: 0.5, vz: v + 24, drag: 0.1, g: 0, s0: 1, s1: 2.4, life: 0.85, alpha: 0.42, wr: 4 }, '#ffffff'))
  }
  ambient(cam, v, dt) {
    if (!this.t.petals) return
    const snow = this.t.id === 'snow'
    this.rate('amb', dt * (snow ? 34 : 22), () => this.sheets.add({ x: cam.x + S() * 22, y: cam.y + 3 + R() * 10, z: cam.z - 8 - R() * 48 + v * 0.8, vx: 3 + S() * 2, vy: -1, vz: 4, s: snow ? 0.1 + R() * 0.1 : 0.16 + R() * 0.16, life: 4.5, g: snow ? 3.5 : 2.6, drag: 1.2 }, this.t.petals))
  }
  update(dt, h) { this.puffs.uni.uH.value = h; this.sheets.update(dt); this.puffs.update(dt) }
}
