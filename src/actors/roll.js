import * as THREE from 'three'
import { clamp, damp, fbm, lerp } from '../util.js'
import { RACE } from '../config.js'
import { heading, roadY, toWorld } from '../world/track.js'
import { skinTex } from '../world/textures.js'

const SEG = 112, W = RACE.width, NX = 15, NR = 9
const SURF = {
  paper: { rough: 0.94, n: 1.1, sheets: 9, sheen: 0.5 }, sushi: { rough: 0.24, n: 1.6, sheets: 5, coat: 0.6 },
  carpet: { rough: 1, n: 1, sheets: 2, sheen: 1 }, tape: { rough: 0.16, n: 0.35, sheets: 4, coat: 1 },
}

/** 一卷会越滚越细的东西。外圈、两个侧面、筒芯分开建，半径变化时改顶点。 */
export class Roll {
  constructor(scene, team) {
    this.team = team
    this.root = new THREE.Group()     // 位置 + 朝向 + 压扁
    this.tilt = new THREE.Group()     // 纸筒模式竖起来
    this.spin = new THREE.Group()     // 滚动
    this.root.add(this.tilt); this.tilt.add(this.spin)
    scene.add(this.root)
    const P = (o) => new THREE.MeshPhysicalMaterial(o)
    this.mOut = P({}); this.mSide = P({ side: THREE.DoubleSide }); this.mCore = P({ roughness: 0.9, side: THREE.DoubleSide })

    // 外圈
    const g = this.gOut = new THREE.BufferGeometry(), n = (SEG + 1) * NX, I = []
    for (let j = 0; j < SEG; j++) for (let i = 0; i < NX - 1; i++) { const q = j * NX + i; I.push(q, q + NX, q + 1, q + 1, q + NX, q + NX + 1) }
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s))
    g.setIndex(I)
    // 侧面
    const h = this.gSide = new THREE.BufferGeometry(), m = (SEG + 1) * NR * 2, J = []
    for (let f = 0; f < 2; f++) for (let j = 0; j < SEG; j++) for (let i = 0; i < NR - 1; i++) { const q = f * (SEG + 1) * NR + j * NR + i; f ? J.push(q, q + NR, q + 1, q + 1, q + NR, q + NR + 1) : J.push(q, q + 1, q + NR, q + 1, q + NR + 1, q + NR) }
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) h.setAttribute(k, new THREE.BufferAttribute(new Float32Array(m * s), s))
    h.setIndex(J)
    this.out = new THREE.Mesh(g, this.mOut); this.sides = new THREE.Mesh(h, this.mSide)
    // 筒芯：有厚度的管子
    const c = RACE.rCore, t = 0.17, L = W / 2 + 0.03
    const core = new THREE.LatheGeometry([[c - t, -L], [c, -L], [c, -L * 0.5], [c, 0], [c, L * 0.5], [c, L], [c - t, L], [c - t, 0], [c - t, -L]].map(([x, y]) => new THREE.Vector2(x, y)), 64)
    core.rotateZ(Math.PI / 2)
    this.core = new THREE.Mesh(core, this.mCore)
    this.filling = new THREE.Mesh(new THREE.CylinderGeometry(c, c * 1.02, L * 2 + 0.1, 48).rotateZ(Math.PI / 2), this.mCore)
    for (const x of [this.out, this.sides, this.core, this.filling]) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; this.spin.add(x) }
    this.up = 0; this.r0 = -1; this.sq = 0
    this.pos = new THREE.Vector3()
    this.wetK = -1; this.base = new THREE.Color(); this.sideBase = new THREE.Color('#fff')
  }
  /** 淋湿：颜色变深、表面发亮 */
  wet(k) {
    if (Math.abs(k - this.wetK) < 0.01) return
    this.wetK = k
    this.mOut.color.copy(this.base).multiplyScalar(1 - k * 0.5); this.mSide.color.copy(this.sideBase).multiplyScalar(1 - k * 0.45)
    this.mOut.roughness = lerp(this.rough, 0.22, k)
  }
  skin(kind) {
    const t = skinTex(kind, this.team.index), s = SURF[kind], tint = kind === 'paper' ? this.team.paper : '#ffffff'
    Object.assign(this.mOut, { map: t.map, normalMap: t.normal, roughness: s.rough, clearcoat: s.coat || 0, clearcoatRoughness: 0.15, sheen: s.sheen || 0, sheenRoughness: 0.6 })
    this.mOut.normalScale.set(s.n, s.n); this.mOut.color.set(tint); this.base.set(tint); this.rough = s.rough; this.wetK = 0; this.mSide.color.set('#fff'); this.mOut.sheenColor.set('#ffffff').multiplyScalar(0.35)
    Object.assign(this.mSide, { map: t.side, normalMap: t.sideNormal, roughness: Math.max(0.35, s.rough) })
    Object.assign(this.mCore, { map: t.core, normalMap: t.coreNormal, roughness: kind === 'sushi' ? 0.4 : 0.9 })
    for (const m of [this.mOut, this.mSide, this.mCore]) m.needsUpdate = true
    this.kind = kind; this.sheets = s.sheets; this.r0 = -1
    this.core.visible = kind !== 'sushi'; this.filling.visible = kind === 'sushi'
  }
  shape(r, w) {
    const rc = RACE.rCore, P = this.gOut.attributes.position.array, N = this.gOut.attributes.normal.array, T = this.gOut.attributes.uv.array
    const rep = Math.max(1, Math.round(this.sheets * r / RACE.rFull)), edge = Math.min(0.28, (r - rc) * 0.5)
    const wob = (a) => 1 + 0.008 * Math.sin(a * 2 + this.team.index) + 0.006 * Math.sin(a * 5 + 1)
    let p = 0, q = 0
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), R = r * wob(a)
      for (let i = 0; i < NX; i++) {
        // 边缘多给几个点，做出松软的圆角
        const k = (i / (NX - 1)) * 2 - 1, x = Math.sign(k) * (1 - (1 - Math.abs(k)) ** 1.7), d = clamp((Math.abs(x) * w / 2 - (w / 2 - edge)) / edge)
        const drop = (1 - Math.sqrt(1 - d * d * 0.96)) * edge, rr = R - drop - (this.kind === 'paper' ? 0.035 * Math.abs(fbm(x * 3, j * 0.23, 2)) : 0)
        P[p] = (x * w) / 2; P[p + 1] = ca * rr; P[p + 2] = sa * rr
        const nx = Math.sign(x) * d * 0.9, l = 1 / Math.hypot(1, nx)
        N[p] = nx * l; N[p + 1] = ca * l; N[p + 2] = sa * l
        T[q] = x * 0.5 + 0.5; T[q + 1] = -(j / SEG) * rep
        p += 3; q += 2
      }
    }
    const S = this.gSide.attributes.position.array, M = this.gSide.attributes.normal.array, U = this.gSide.attributes.uv.array
    p = 0; q = 0
    for (let f = 0; f < 2; f++) for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), sgn = f ? 1 : -1
      for (let i = 0; i < NR; i++) {
        const t = i / (NR - 1), rr = lerp(rc, r * wob(a) - edge * 0.8, t)
        // 纸层轻微错位，不是机加工平面
        S[p] = sgn * (w / 2 - 0.02 + 0.05 * Math.sin(rr * 5.2 + f * 2) * (1 - t * t) * (r > rc + 0.3 ? 1 : 0)); S[p + 1] = ca * rr; S[p + 2] = sa * rr
        M[p] = sgn; M[p + 1] = 0; M[p + 2] = 0
        U[q] = (j / SEG) * 6; U[q + 1] = rr * 0.55
        p += 3; q += 2
      }
    }
    for (const g of [this.gOut, this.gSide]) for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true
  }
  update(a, dt) {
    const w = W * (1 + (a.grow - 1) * 0.55)
    const key = a.r + a.grow * 10
    if (Math.abs(key - this.r0) > 0.012) { this.shape(Math.max(a.r, RACE.rCore + 0.02), w); this.r0 = key }
    const paper = a.mode === 'roll' || a.r > RACE.rCore * 1.06
    this.out.visible = this.sides.visible = paper
    this.up = damp(this.up, a.mode === 'core' ? 1 : 0, 6, dt)
    this.sq = damp(this.sq, a.squash, 14, dt)
    toWorld(a.s, a.u, this.pos); this.pos.y = a.y
    this.root.position.copy(this.pos)
    this.root.rotation.y = heading(a.s) + Math.atan2(a.du, Math.max(a.v, 6)) * 0.8 + a.yaw
    // 横向移动时微微侧倾
    this.root.rotation.z = (1 - this.up) * clamp(-a.du * 0.018, -0.1, 0.1)
    const rate = a.v / Math.max(a.r, 1)
    if (a.mode === 'core') {
      const p = a.hop % 1, land = Math.exp(-(((p - 0.03) / 0.07) ** 2)) + Math.exp(-(((p - 1.03) / 0.07) ** 2))
      this.tilt.rotation.z = this.up * Math.PI / 2
      this.root.rotation.x = Math.sin(p * 6.283) * 0.22 * this.up
      const k = land * 0.2 * this.up
      this.root.scale.set(1 + k * 0.7, 1 - k, 1 + k * 0.7)
      this.root.position.y -= (k * W) / 2
      this.spin.rotation.x = damp(this.spin.rotation.x % 6.283, 0, 5, dt)
    } else {
      this.tilt.rotation.z = this.up * Math.PI / 2
      this.root.rotation.x = damp(this.root.rotation.x, 0, 8, dt)
      this.spin.rotation.x += rate * dt
      const q = this.sq * 0.5
      this.root.scale.set(1 + q * 0.45, 1 - q, 1 + q * 0.4)
      this.root.position.y -= a.r * q
    }
    this.ground = roadY(a.s)
  }
}
