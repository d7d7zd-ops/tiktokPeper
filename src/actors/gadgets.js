import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, damp, fbm, lerp, smooth } from '../util.js'
import { GIFTS } from '../config.js'
import { roadY, toWorld } from '../world/track.js'
import { limb, meshSDF, smin } from './sdf.js'

const phys = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, ...o })
const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y))

function peelGeo() {
  return meshSDF((x, y, z) => {
    let d = limb(x, y, z, [0, 0.55, 0], [0, 1.15, 0], 0.2, 0.08)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4, c = Math.cos(a), s = Math.sin(a)
      const p = [c * x + s * z, y * 1, -s * x + c * z] // 每瓣在自己的坐标里是扁的
      const q = (u, v) => limb(p[0], p[1], p[2] * 0.62, u, v, 0.15, 0.13)
      d = smin(d, smin(q([0, 0.55, 0], [0.6, 0.32, 0]), q([0.6, 0.32, 0], [1.15, 0.06, 0]), 0.1), 0.08)
    }
    return d
  }, [-1.5, -0.2, -1.5], [1.5, 1.35, 1.5], 0.075)
}
function cloudGeo() {
  const B = [[0, 0, 0, 2.5], [-2.6, -0.3, 0.3, 1.9], [2.6, -0.2, -0.2, 2], [-1.2, 1.3, -0.2, 1.9], [1.4, 1.2, 0.3, 1.8], [-4.1, -0.7, 0, 1.2], [4.2, -0.7, 0.1, 1.25], [0.3, -0.2, 1.5, 1.7], [-0.5, 0, -1.5, 1.7]]
  const g = meshSDF((x, y, z) => {
    let d = 9
    for (const [a, b, c, r] of B) d = smin(d, Math.hypot(x - a, (y - b) * 1.12, z - c) - r, 0.55)
    return Math.max(d + fbm(x * 0.9 + z * 0.5, y * 0.9 - z * 0.7, 4) * 0.62, -1.75 - y)
  }, [-6, -2.3, -4], [6, 4, 4], 0.27)
  g.computeVertexNormals()
  return g
}

/** 四种道具礼物的实物：香蕉皮、皮搋子、辣椒火箭、乌云。由比赛状态驱动，自己不判胜负。 */
export class Gadgets {
  constructor(scene, fx) {
    this.fx = fx; this.w = { x: 0, z: 0 }; this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0)
    const mk = (g, m, p = scene) => { const q = new THREE.Mesh(g, m); q.castShadow = true; p.add(q); return q }
    const group = () => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g }
    const peel = peelGeo(), pm = phys('#ffcf1f', { roughness: 0.45, clearcoat: 0.3 })
    const red = phys('#c4261b', { roughness: 0.28, clearcoat: 0.7 }), wood = phys('#c08a4c', { roughness: 0.6 }), rope = phys('#efe7d2', { roughness: 1 })
    const chili = meshSDF((x, y, z) => {
      let d = limb(x, y, z, [0, 0, -1.7], [0, 0.05, 0], 0.62, 0.66); d = smin(d, limb(x, y, z, [0, 0.05, 0], [0, 0.3, 1.6], 0.64, 0.34), 0.2)
      return smin(d, limb(x, y, z, [0, 0.3, 1.6], [0, 0.95, 2.7], 0.34, 0.06), 0.2)
    }, [-0.9, -0.9, -2.6], [0.9, 1.3, 3], 0.1)
    const cup = new THREE.LatheGeometry(V([[0.25, 1.5], [0.6, 1.42], [1.05, 1.0], [1.3, 0.4], [1.55, 0], [1.45, -0.05], [1.15, 0.4], [0.9, 0.9], [0, 1.2]]), 36)
    const cloud = cloudGeo()
    this.sets = [0, 1].map(() => {
      const s = { peel: mk(peel, pm), plunger: group(), chili: group(), cloud: group() }
      s.peel.visible = false
      mk(cup, red, s.plunger); mk(new THREE.CylinderGeometry(0.2, 0.2, 5, 16).translate(0, 3.9, 0), wood, s.plunger); mk(new THREE.SphereGeometry(0.28, 16, 12).translate(0, 6.4, 0), wood, s.plunger)
      s.rope = mk(new THREE.CylinderGeometry(0.1, 0.1, 1, 8), rope); s.rope.visible = false
      for (const x of [-1, 1]) {
        const r = mk(chili, phys('#e0140c', { roughness: 0.14, clearcoat: 1 }), s.chili); r.position.x = x
        const cap = mk(new THREE.CylinderGeometry(0.72, 0.5, 0.35, 10).rotateX(Math.PI / 2).translate(0, 0, -2.15), phys('#2f7d2a'), r); cap.castShadow = false
      }
      s.cloudMat = new THREE.MeshStandardMaterial({ color: '#7c8698', roughness: 1, emissive: '#bcd0ff', emissiveIntensity: 0, transparent: true })
      mk(cloud, s.cloudMat, s.cloud)
      // 雨丝：每根在片内循环下落
      const n = 320, P = [], T = []
      for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 9.5, z = (Math.random() - 0.5) * 5, h = Math.random(); P.push(x, 0, z, x, -1.5, z); T.push(h, h) }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1))
      s.rainUni = { uT: { value: 0 }, uA: { value: 0 } }
      const rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: s.rainUni, vertexShader: 'attribute float aT;uniform float uT;void main(){vec3 p=position;p.y-=1.5+fract(aT+uT*1.9)*12.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'uniform float uA;void main(){gl_FragColor=vec4(.8,.9,1.,uA*.6);}' }))
      rain.frustumCulled = false; s.cloud.add(rain); s.show = 0
      return s
    })
  }
  update(race, rolls, dt, t) {
    for (let k = 0; k < 2; k++) {
      const a = race.teams[k], o = race.teams[1 - k], R = rolls[k], O = rolls[1 - k], s = this.sets[k], h = R.root.rotation.y - a.yaw
      // 香蕉皮：从对面抛过来落在纸卷前，踩中后被碾飞
      const p = a.peel
      s.peel.visible = !!p
      if (p) {
        const f = clamp(p.t / GIFTS.banana.fly)
        toWorld(a.s + lerp(0, a.r * 0.5, f), a.u, this.w)
        this.b.set(this.w.x, roadY(a.s + a.r * 0.5) + 0.2, this.w.z)
        this.a.copy(O.root.position); this.a.y += o.r + 2
        s.peel.position.lerpVectors(this.a, this.b, f); s.peel.position.y += Math.sin(Math.PI * f) * 8
        s.peel.rotation.set(f * 9, f * 7, 0); s.peel.scale.setScalar(2)
      }
      // 皮搋子：k 队射向对面
      const g = a.plunger
      s.plunger.visible = s.rope.visible = !!g
      if (g) {
        const f = smooth(0, GIFTS.plunger.fly, g.t), back = smooth(GIFTS.plunger.time - 0.35, GIFTS.plunger.time, g.t), e = f * (1 - back)
        this.a.copy(R.root.position); this.a.y += a.r + 1.5
        this.b.copy(O.root.position); this.b.y += (o.mode === 'core' ? 2.5 : o.r * 0.82); this.b.z += o.r * 0.55; this.b.x += (k ? 1 : -1) * 1.2
        const pos = s.plunger.position.lerpVectors(this.a, this.b, e); pos.y += Math.sin(Math.PI * e) * 5
        const dir = this.a.clone().sub(this.b); dir.y += 3; dir.normalize()
        s.plunger.quaternion.setFromUnitVectors(this.up, dir)
        const pull = f >= 1 && !back ? Math.sin(t * 34) * 0.09 : 0
        s.plunger.scale.set(1.15 - pull, 1.15 + pull, 1.15 - pull)
        const tail = pos.clone().addScaledVector(dir, 7.2), v = this.a.clone().sub(tail), len = Math.max(0.1, v.length())
        s.rope.position.copy(tail).addScaledVector(v, 0.5); s.rope.quaternion.setFromUnitVectors(this.up, v.normalize()); s.rope.scale.set(1, len, 1)
      }
      // 辣椒火箭：绑在轴两端，朝后喷火
      const on = a.chiliT > 0
      s.chili.visible = on
      if (on) {
        s.chili.position.copy(R.root.position); s.chili.rotation.y = h
        const x = a.mode === 'core' ? 2.1 : 3.9 * (1 + (a.grow - 1) * 0.55), S = Math.min(1, a.chiliT * 3) * 1.6
        s.chili.children[0].position.x = -x - 0.9; s.chili.children[1].position.x = x + 0.9; s.chili.children[0].rotation.y = 0.45; s.chili.children[1].rotation.y = -0.45
        for (const c of s.chili.children) { c.scale.setScalar(S); c.position.y = a.mode === 'core' ? 0 : a.r * 0.35; c.rotation.z = Math.sin(t * 40) * 0.04 }
        this.fx.rate('ch' + k, dt * 130, () => {
          const d = Math.random() < 0.5 ? -1 : 1, lx = d * (x + 2.3), q = Math.random()
          this.fx.puffs.add({ x: s.chili.position.x + Math.cos(h) * lx - Math.sin(h) * 3, y: s.chili.position.y + (a.mode === 'core' ? 0 : a.r * 0.35) + (Math.random() - 0.5) * 0.5, z: s.chili.position.z - Math.sin(h) * lx - Math.cos(h) * 3, vx: d * 7 + (Math.random() - 0.5) * 3, vy: 1.5, vz: a.v - 19 - q * 14, s0: 1.8, s1: 4, life: 0.35 + q * 0.35, alpha: 1, drag: 0.4, g: -3 }, q < 0.3 ? FIRE[0] : q < 0.75 ? FIRE[1] : FIRE[2])
        })
      }
      // 乌云
      s.show = damp(s.show, a.cloudT > 0 ? 1 : 0, 5, dt)
      s.cloud.visible = s.show > 0.02
      if (s.cloud.visible) {
        s.cloud.position.copy(R.root.position); s.cloud.position.y += (a.mode === 'core' ? 4 : a.r) + 5.6 + (1 - s.show) * 8 + Math.sin(t * 1.6) * 0.3
        s.cloud.rotation.y = h; s.cloud.scale.setScalar(0.3 + 0.55 * s.show); s.cloudMat.opacity = s.show
        const bolt = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 17) - 0.55) * 3
        s.cloudMat.emissiveIntensity = bolt; s.rainUni.uT.value = t; s.rainUni.uA.value = a.cloudT > 0 ? s.show : 0
      }
      R.wet(s.show)
    }
  }
}
const FIRE = [new THREE.Color(5, 3.4, 1.1), new THREE.Color(4.2, 1.5, 0.2), new THREE.Color(2, 0.35, 0.06)]
