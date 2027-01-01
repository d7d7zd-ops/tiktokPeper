import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, lerp, rng } from '../util.js'
import { barkTex, leafCard, needleCard } from './textures.js'
import { limb, meshSDF, smin } from '../actors/sdf.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)

/** 一组四边形贴片；法线朝外鼓，树冠受光才像一团而不是纸片 */
function cards(list, center) {
  const P = [], N = [], T = [], I = [], up = V(0, 1, 0)
  for (const { o, dir, w, l, roll = 0 } of list) {
    const side = V().crossVectors(dir, up)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize().applyAxisAngle(dir, roll)
    const b = P.length / 3
    for (const [i, j] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const p = o.clone().addScaledVector(side, i * w).addScaledVector(dir, j * l)
      P.push(p.x, p.y, p.z); T.push(i + 0.5, 1 - j)
      const n = p.clone().sub(center(p)).normalize(); N.push(n.x, n.y, n.z)
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I)
  return g
}
function pineGeo() {
  const r = rng(5), L = []
  for (let i = 0; i < 92; i++) {
    const t = (i / 92) ** 0.86, y = lerp(1.3, 11.2, t), a = i * 2.39996 + r() * 0.4, l = lerp(3.5, 0.75, t) * (0.85 + r() * 0.3)
    L.push({ o: V(0, y, 0), dir: V(Math.cos(a), lerp(-0.34, 0.5, t ** 2), Math.sin(a)).normalize(), w: l * 0.95, l, roll: (r() - 0.5) * 0.7 })
  }
  for (let i = 0; i < 4; i++) L.push({ o: V(0, 10.6, 0), dir: V(0, 1, 0), w: 0.9, l: 1.7, roll: i * 0.8 })
  const trunk = new THREE.CylinderGeometry(0.06, 0.34, 11.5, 8).translate(0, 5.6, 0)
  return [cards(L, (p) => V(0, p.y - 1.1, 0)), trunk]
}
function leafTreeGeo() {
  const r = rng(8), parts = [], L = [], tips = []
  const branch = (a, dir, len, rad, depth) => {
    const b = a.clone().addScaledVector(dir, len)
    const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, 7).translate(0, len / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)).translate(a.x, a.y, a.z); parts.push(g)
    if (depth === 0) { tips.push(b); return }
    const n = depth === 3 ? 4 : 3, a0 = r() * 6
    for (let i = 0; i < n; i++) { const q = a0 + (i / n) * 6.28; branch(b, dir.clone().multiplyScalar(0.75).add(V(Math.cos(q) * 0.8, 0.22 + r() * 0.25, Math.sin(q) * 0.8)).normalize(), len * (0.72 + r() * 0.16), rad * 0.6, depth - 1) }
  }
  branch(V(0, -0.2, 0), V(0.08, 1, 0.04).normalize(), 2.5, 0.34, 3)
  for (const t of tips) for (let i = 0; i < 4; i++) {
    const d = V(r() - 0.5, r() - 0.4, r() - 0.5).normalize(), s = 2 + r() * 1.1
    L.push({ o: t.clone().addScaledVector(d, -s * 0.5).add(V(r() - 0.5, r() * 0.5, r() - 0.5)), dir: d, w: s, l: s, roll: r() * 6 })
  }
  return [cards(L, () => V(0, 4.6, 0)), mergeGeometries(parts)]
}
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = V()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const a = fbm(v.x * 1.6 + 4, v.y * 1.6 + v.z * 1.9, 4), cut = Math.max(Math.abs(v.x * 0.8 + v.y * 0.5), Math.abs(v.z * 0.9 - v.y * 0.4), Math.abs(v.y))
    v.multiplyScalar((0.62 / Math.max(cut, 0.55)) * (1 + a * 0.5)); v.y *= 0.72
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}
function cactusGeo() {
  const f = (x, y, z) => {
    let d = limb(x, y, z, [0, 0, 0], [0, 4.6, 0], 0.46, 0.4)
    d = smin(d, limb(x, y, z, [0, 1.7, 0], [1.25, 2.0, 0], 0.27, 0.29), 0.2); d = smin(d, limb(x, y, z, [1.25, 2.0, 0], [1.3, 3.7, 0], 0.3, 0.26), 0.2)
    d = smin(d, limb(x, y, z, [0, 2.4, 0], [-1.05, 2.7, 0.2], 0.25, 0.27), 0.2); d = smin(d, limb(x, y, z, [-1.05, 2.7, 0.2], [-1.1, 3.9, 0.2], 0.27, 0.23), 0.2)
    const cx = x > 0.7 ? 1.28 : x < -0.65 ? -1.08 : 0, cz = x < -0.65 ? 0.2 : 0
    return d + Math.cos(Math.atan2(z - cz, x - cx) * 11) * 0.028
  }
  return meshSDF(f, [-1.6, -0.3, -0.8], [1.8, 5.3, 0.9], 0.125)
}
const swayUni = { uT: { value: 0 } }
const sway = (m, k) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = swayUni.uT
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.17;transformed.x+=sin(uT*1.7+ph+position.y*.35)*position.y*${k};transformed.z+=cos(uT*1.3+ph+position.x)*position.y*${k};\n#endif`)
  }
  return m
}
/** 背光时叶片透亮 */
const foliage = (map, extra = {}) => sway(new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, ...extra }), '.012')

export function plantKinds(chunks) {
  const make = (cap, list, o) => {
    const meshes = list.map(([g, m, shadow = true]) => {
      const x = new THREE.InstancedMesh(g, m, cap * chunks)
      x.frustumCulled = false; x.castShadow = shadow; x.receiveShadow = true; x.visible = false
      return x
    })
    const zero = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -9999, 0)
    for (const m of meshes) for (let i = 0; i < m.count; i++) m.setMatrixAt(i, zero)
    return { cap, meshes, min: 18, max: 90, bias: 1.3, size: [0.9, 1.6], tilt: 0.06, sink: 0.1, uni: swayUni, ...o }
  }
  const bark = new THREE.MeshStandardMaterial({ map: barkTex(), roughness: 1 })
  const [pc, pt] = pineGeo(), [lc, lt] = leafTreeGeo()
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o })
  const rockMat = std('#8f8a80')
  rockMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position*2.;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;float rh(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}float rn(vec3 p){vec3 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(rh(p),rh(p+vec3(1,0,0)),f.x),mix(rh(p+vec3(0,1,0)),rh(p+vec3(1,1,0)),f.x),f.y),mix(mix(rh(p+vec3(0,0,1)),rh(p+vec3(1,0,1)),f.x),mix(rh(p+vec3(0,1,1)),rh(p+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <map_fragment>', 'float rk=rn(vR*2.)*.5+rn(vR*6.)*.3+rn(vR*17.)*.2;diffuseColor.rgb*=.45+rk*.95;')
  }
  // 花：几片小花瓣 + 茎
  const fl = [], stem = new THREE.CylinderGeometry(0.012, 0.016, 0.5, 4).translate(0, 0.25, 0)
  for (let i = 0; i < 6; i++) fl.push(new THREE.CircleGeometry(0.075, 6).scale(0.7, 1, 1).translate(0, 0.085, 0).rotateX(-1.1).rotateY(i * 1.047).translate(0, 0.5, 0))
  const petal = new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.7 })
  petal.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat h=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*437.5);vC=h<.4?vec3(.95,.93,.88):h<.7?vec3(.95,.72,.1):vec3(.56,.3,.78);\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <map_fragment>', 'diffuseColor.rgb=vC;')
  }
  // 石灯笼
  const lan = mergeGeometries([
    new THREE.CylinderGeometry(0.5, 0.62, 0.3, 6).translate(0, 0.15, 0), new THREE.CylinderGeometry(0.19, 0.24, 1.2, 8).translate(0, 0.9, 0),
    new THREE.CylinderGeometry(0.5, 0.3, 0.25, 6).translate(0, 1.6, 0), new THREE.CylinderGeometry(0.16, 0.92, 0.5, 6).translate(0, 2.55, 0), new THREE.SphereGeometry(0.15, 10, 8).translate(0, 2.88, 0),
  ])
  const glow = new THREE.CylinderGeometry(0.33, 0.33, 0.6, 6).translate(0, 2.02, 0)

  // 草丛：弯叶片，叶尖偏亮
  const P = [], N = [], r = rng(3)
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, d = r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, q = r() * 6.28, h = 0.3 + r() * 0.42, w = 0.035, lean = 0.1 + r() * 0.28
    const sx = Math.cos(q) * w, sz = Math.sin(q) * w, lx = -Math.sin(q) * lean, lz = Math.cos(q) * lean
    const A = [x - sx, 0, z - sz], B = [x + sx, 0, z + sz], C = [x + lx * 0.4 - sx * 0.7, h * 0.6, z + lz * 0.4 - sz * 0.7], D = [x + lx * 0.4 + sx * 0.7, h * 0.6, z + lz * 0.4 + sz * 0.7], T = [x + lx, h, z + lz]
    P.push(...A, ...B, ...C, ...B, ...D, ...C, ...C, ...D, ...T)
    for (let k = 0; k < 9; k++) N.push(lx * 0.4, 1, lz * 0.4)
  }
  const gg = new THREE.BufferGeometry()
  gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  const grassUni = { uT: swayUni.uT, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } }
  const gm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 })
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, grassUni)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;varying float vH;varying float vK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=position.y/.7;\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.25+instanceMatrix[3].z*.2;vK=fract(ph*7.3);transformed.xz+=vec2(sin(uT*2.6+ph),cos(uT*2.1+ph*1.3))*position.y*position.y*.34;\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uA,uB;varying float vH;varying float vK;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb=mix(uA*.42,mix(uA,uB,vK*.6+.2),smoothstep(0.,.9,vH));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
  }
  return {
    grass: { ...make(620, [[gg, gm, false]], { min: 12.3, max: 46, bias: 1.7, size: [1, 2.1], tilt: 0.2, sink: 0.02 }), uni: grassUni },
    pine: make(14, [[pc, foliage(needleCard(false))], [pt, bark]], { size: [0.8, 1.7] }),
    snowpine: make(14, [[pc, foliage(needleCard(true))], [pt, bark]], { size: [0.8, 1.7] }),
    sakura: make(11, [[lc, foliage(leafCard('sakura'), { emissive: '#ff9dbb', emissiveIntensity: 0.1 })], [lt, bark]], { min: 17, max: 80, size: [0.95, 1.5] }),
    rock: make(9, [[rockGeo(), rockMat]], { min: 15, size: [0.6, 3.2], tilt: 1, sink: 0.25, bias: 1.6 }),
    cactus: make(8, [[cactusGeo(), std('#4f7a45', { roughness: 0.7 })]], { min: 16, size: [0.7, 1.5] }),
    flower: make(70, [[mergeGeometries(fl), petal, false], [stem, std('#4e7a2c'), false]], { min: 12.5, max: 34, size: [0.9, 1.7], tilt: 0.5, sink: 0 }),
    lantern: make(2, [[lan, std('#9b978e')], [glow, std('#ffdf9a', { emissive: '#ffb347', emissiveIntensity: 1.6 })]], { min: 14.5, max: 16, size: [1.2, 1.4], tilt: 0 }),
  }
}
