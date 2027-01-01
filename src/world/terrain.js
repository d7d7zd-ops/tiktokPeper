import * as THREE from 'three'
import { rng, smooth } from '../util.js'
import { RACE } from '../config.js'
import { centerX, groundY, heading, toWorld } from './track.js'
import { groundTex } from './textures.js'
import { plantKinds } from './plants.js'

const LEN = 40, ROWS = 40, BACK = 8, AHEAD = 8, COUNT = BACK + AHEAD
const U = [] // 横向分布：赛道附近密，远处疏
for (let u = 0; u < 16; u += 1.25) U.push(u)
for (let u = 16, d = 1.8; u < 300; u += d, d *= 1.2) U.push(u)
const COLS = [...U.slice(1).reverse().map((u) => -u), ...U]
const NC = COLS.length

/** 围绕镜头滚动重建的地形块，植被与草按块复用实例槽位 */
export class Terrain {
  constructor(scene) {
    this.scene = scene
    this.tint = { uRoadT: { value: new THREE.Color() }, uSideT: { value: new THREE.Color() }, uRoad: { value: null }, uSide: { value: null }, uRoadN: { value: null }, uSideN: { value: null } }
    this.mat = this.material()
    const idx = []
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < NC - 1; i++) { const q = j * NC + i; idx.push(q, q + NC, q + 1, q + 1, q + NC, q + NC + 1) }
    this.chunks = Array.from({ length: COUNT }, (_, slot) => {
      const g = new THREE.BufferGeometry(), n = (ROWS + 1) * NC
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(n), 1))
      g.setIndex(idx)
      const m = new THREE.Mesh(g, this.mat)
      m.receiveShadow = true; m.frustumCulled = false; m.visible = false
      scene.add(m)
      return { m, slot, at: -999 }
    })
    this.kinds = plantKinds(COUNT)
    for (const k of Object.values(this.kinds)) scene.add(...k.meshes)
  }
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.tint)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU;varying float vU;varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=aU;vW=position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying float vU;varying vec3 vW;uniform vec3 uRoadT,uSideT;uniform sampler2D uRoad,uSide,uRoadN,uSideN;
        float gK;
        vec3 two(sampler2D t,vec2 p){return mix(texture2D(t,p).rgb,texture2D(t,p.yx*.31+.37).rgb,.45);}`)
        .replace('#include <map_fragment>', /* glsl */`
        vec2 wp=vW.xz;
        float mac=texture2D(uSide,wp*.006).g*.6+texture2D(uRoad,wp*.0113).g*.4;
        float a=abs(vU);
        float edge=texture2D(uRoad,wp*.05).r*3.2+texture2D(uSide,wp*.17).g*2.6;
        gK=smoothstep(12.2,13.8,a+edge-2.);
        vec3 road=two(uRoad,wp*.11)*uRoadT;
        // 滚出来的车辙和中间的高草带
        float rut=smoothstep(3.9,1.2,abs(a-4.9));
        road*=1.-.2*rut;
        road=mix(road,two(uSide,wp*.16)*uSideT,smoothstep(.55,.9,1.-a*.9+edge*.24-.35)*.55);
        vec3 side=two(uSide,wp*.13)*uSideT;
        side*=mix(.85,1.5,smoothstep(.15,.6,mac));
        diffuseColor.rgb=mix(road,side,gK);`)
        .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 nt=mix(texture2D(uRoadN,wp*.11).xyz*2.-1.,texture2D(uSideN,wp*.13).xyz*2.-1.,gK);
        normal=normalize(normal+(viewMatrix*vec4(nt.x,0.,-nt.y,0.)).xyz*.8);`)
    }
    return m
  }
  apply(theme) {
    const r = groundTex(theme.road), s = groundTex(theme.side), t = this.tint
    t.uRoad.value = r.map; t.uRoadN.value = r.normal; t.uSide.value = s.map; t.uSideN.value = s.normal
    t.uRoadT.value.set(theme.roadTint); t.uSideT.value.set(theme.sideTint)
    this.theme = theme
    for (const k of Object.values(this.kinds)) for (const m of k.meshes) m.visible = false
    for (const [name] of theme.plants) for (const m of this.kinds[name].meshes) m.visible = true
    const g = this.kinds.grass
    g.meshes[0].visible = true
    g.uni.uA.value.set(theme.grass); g.uni.uB.value.set(theme.grassTip)
    for (const c of this.chunks) c.at = -999
  }
  /** budget：一帧最多重建几块，避免卡顿 */
  update(focusS, budget = 1, time = 0) {
    for (const k of Object.values(this.kinds)) if (k.uni?.uT) k.uni.uT.value = time
    const mid = Math.floor(focusS / LEN)
    const need = new Set()
    for (let i = mid - BACK + 1; i <= mid + AHEAD; i++) need.add(i)
    const free = []
    for (const c of this.chunks) if (!need.delete(c.at)) free.push(c)
    for (const at of [...need].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))) {
      if (budget-- <= 0 || !free.length) break
      this.build(free.pop(), at)
    }
  }
  build(c, at) {
    c.at = at
    const g = c.m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, A = g.attributes.aU.array
    let p = 0, q = 0
    const e = 0.45, w = {}
    for (let j = 0; j <= ROWS; j++) {
      const s = at * LEN + (j / ROWS) * LEN
      for (let i = 0; i < NC; i++) {
        // 整排平移而不旋转，弯道内侧才不会自交
        const u = COLS[i]
        w.x = centerX(s) + u; w.z = s
        const y = groundY(w.x, w.z), nx = y - groundY(w.x + e, w.z), nz = y - groundY(w.x, w.z + e)
        const l = 1 / Math.hypot(nx, e, nz)
        P[p] = w.x; P[p + 1] = y; P[p + 2] = w.z
        N[p] = nx * l; N[p + 1] = e * l; N[p + 2] = nz * l
        A[q++] = u; p += 3
      }
    }
    for (const k of ['position', 'normal', 'aU']) g.attributes[k].needsUpdate = true
    c.m.visible = true
    this.plant(c, at)
  }
  plant(c, at) {
    const r = rng(at * 7331 + this.theme.id.length * 97), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3()
    const list = [...this.theme.plants, ['grass', this.kinds.grass.cap * this.theme.grassDensity]]
    for (const [name, count] of list) {
      const k = this.kinds[name], n = Math.min(k.cap, Math.floor(count + r()))
      for (let i = 0; i < k.cap; i++) {
        if (i < n) {
          const s = (at + r()) * LEN, side = r() < 0.5 ? -1 : 1
          const nearFinish = s > RACE.length - 50 && s < RACE.length + 90
          let u = side * (k.min + (k.max - k.min) * r() ** k.bias)
          if (nearFinish && name !== 'grass') u = side * Math.max(Math.abs(u), 42)
          const x = centerX(s) + u, z = s, size = k.size[0] + (k.size[1] - k.size[0]) * r()
          e.set((r() - 0.5) * k.tilt, r() * 6.28, (r() - 0.5) * k.tilt)
          M.compose(v.set(x, groundY(x, z) - k.sink * size, z), q.setFromEuler(e), sc.set(size, size * (0.85 + r() * 0.35), size))
        } else M.makeScale(0, 0, 0).setPosition(0, -9999, 0)
        for (const m of k.meshes) m.setMatrixAt(c.slot * k.cap + i, M)
      }
      for (const m of k.meshes) m.instanceMatrix.needsUpdate = true
    }
  }
}
