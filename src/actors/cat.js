import * as THREE from 'three'
import { clamp, lerp, smooth } from '../util.js'
import { GIFTS, RACE } from '../config.js'
import { toWorld } from '../world/track.js'
import { limb, meshSDF, smin, sphere } from './sdf.js'

/* 大橘猫：分部件 SDF 建模 + 壳层毛发。跳上对面纸卷，抱着一顿猛挠。 */
const SHELLS = 11
const RES = 0.024
const parts = () => {
  const body = meshSDF((x, y, z) => {
    let d = limb(x, y, z, [0, 0, -0.3], [0, 0.03, 0.24], 0.185, 0.165)
    d = smin(d, sphere(x, y, z, 0, -0.05, -0.05, 0.17, 1, 0.95, 1.5), 0.1)
    d = smin(d, sphere(x, y, z, 0, 0.0, -0.34, 0.19), 0.1)
    return smin(d, limb(x, y, z, [0, 0.06, 0.24], [0, 0.17, 0.36], 0.14, 0.11), 0.1)
  }, [-0.3, -0.32, -0.62], [0.3, 0.36, 0.56], RES)
  const head = meshSDF((x0, y, z) => {
    const x = Math.abs(x0)
    let d = sphere(x, y, z, 0, 0, 0, 0.17, 1.08, 0.93, 0.95)
    d = smin(d, sphere(x, y, z, 0.085, -0.05, 0.06, 0.088), 0.06)
    d = smin(d, sphere(x, y, z, 0.034, -0.052, 0.15, 0.044), 0.03)
    d = smin(d, sphere(x, y, z, 0, -0.088, 0.125, 0.036), 0.03)
    d = smin(d, sphere(x, y, z, 0, -0.01, 0.14, 0.035, 1, 1.2, 1), 0.04)
    const ear = Math.max(limb(x, y, z * 1.7, [0.1, 0.1, -0.03], [0.135, 0.25, -0.05], 0.066, 0.008), -limb(x, y, z * 1.7, [0.104, 0.12, 0.05], [0.134, 0.235, 0.0], 0.038, 0.004))
    d = smin(d, ear, 0.03)
    return Math.max(d, -sphere(x, y, z, 0.07, 0.018, 0.155, 0.034))
  }, [-0.28, -0.2, -0.24], [0.28, 0.33, 0.26], 0.0165)
  const arm = meshSDF((x, y, z) => {
    let d = limb(x, y, z, [0, 0.02, 0], [0, -0.17, 0.015], 0.085, 0.06); d = smin(d, limb(x, y, z, [0, -0.17, 0.015], [0, -0.38, 0.03], 0.06, 0.05), 0.04)
    return smin(d, sphere(x, y, z, 0, -0.405, 0.055, 0.06, 1, 0.85, 1.2), 0.03)
  }, [-0.13, -0.5, -0.13], [0.13, 0.15, 0.17], 0.02)
  const leg = meshSDF((x, y, z) => {
    let d = sphere(x, y, z, 0, 0, 0.02, 0.135, 0.72, 1.15, 1.1); d = smin(d, limb(x, y, z, [0, -0.1, 0.08], [0, -0.24, -0.06], 0.07, 0.045), 0.06)
    return smin(d, limb(x, y, z, [0, -0.26, -0.06], [0, -0.28, 0.1], 0.045, 0.05), 0.03)
  }, [-0.15, -0.36, -0.2], [0.15, 0.2, 0.22], 0.02)
  const tail = meshSDF((x, y, z) => limb(x, y, z, [0, 0, 0], [0, 0, -0.72], 0.058, 0.05), [-0.1, -0.1, -0.82], [0.1, 0.1, 0.1], 0.025)
  return { body, head, arm, leg, tail }
}
function furMat(uni, kind) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.FrontSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;varying float vS;uniform float uT;')
      .replace('#include <begin_vertex>', `vec3 transformed=position;vR=position;vS=float(gl_InstanceID)/${SHELLS - 1}.;
        ${kind === 'tail' ? 'float q=-position.z;transformed.y+=q*q*.95+sin(uT*7.+q*3.)*q*.16;transformed.x+=sin(uT*5.+q*4.)*q*.38;' : ''}
        transformed+=(normal+vec3(0.,-.35,${kind === 'head' ? '-.55' : '-.45'})*vS)*vS*${kind === 'head' ? '.03' : '.046'};`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vR;varying float vS;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', /* glsl */`
      float strand=n3(vR*120.);if(vS>.02&&strand<vS*.78+.12)discard;
      float w=n3(vR*7.)*.9,st;
      ${kind === 'head' ? 'st=sin((abs(vR.x)*1.5+max(0.,vR.y)*.25)*46.+w*2.)*smoothstep(-.02,.06,vR.y)+.0;'
        : kind === 'body' || kind === 'tail' ? 'st=sin(vR.z*34.+w*3.5+abs(vR.x)*5.);' : 'st=sin(vR.y*44.+w*3.);'}
      vec3 or=vec3(.86,.36,.075),dk=vec3(.5,.145,.02),wh=vec3(.95,.87,.75);
      vec3 c=mix(or,dk,smoothstep(.1,.75,st)*.85);
      ${kind === 'head' ? 'float mz=smoothstep(.02,-.035,vR.y)*smoothstep(.02,.1,vR.z);c=mix(c,wh,mz);if(vR.y>.13&&vR.z>-.03)c=mix(c,vec3(.95,.55,.48),.7);'
        : kind === 'body' ? 'c=mix(c,wh,smoothstep(-.06,-.16,vR.y)+smoothstep(.33,.43,vR.z)*smoothstep(.16,.05,vR.y));' : kind === 'tail' ? 'c=mix(c,wh,smoothstep(.6,.68,-vR.z));' : 'c=mix(c,wh,smoothstep(-.2,-.3,vR.y));'}
      c*=mix(.5,1.15,vS)*(.82+strand*.36);
      diffuseColor.rgb=c;`)
  }
  m.customProgramCacheKey = () => 'fur' + kind
  return m
}
class Cat {
  constructor(geo, uni, mats) {
    this.root = new THREE.Group(); this.hips = new THREE.Group(); this.root.add(this.hips)
    const id = new THREE.Matrix4()
    const mk = (k, parent, x, y, z, flip = 1) => {
      const g = new THREE.Group(); g.position.set(x, y, z)
      const m = new THREE.InstancedMesh(geo[k], mats[k], SHELLS)
      for (let i = 0; i < SHELLS; i++) m.setMatrixAt(i, id)
      m.frustumCulled = false; m.receiveShadow = true; m.scale.x = flip
      const sh = new THREE.Mesh(geo[k], mats.shadow); sh.castShadow = true; sh.frustumCulled = false
      g.add(m, sh); parent.add(g)
      return g
    }
    this.body = mk('body', this.hips, 0, 0, 0)
    this.head = mk('head', this.hips, 0, 0.26, 0.45)
    this.arms = [-1, 1].map((s) => mk('arm', this.hips, s * 0.115, -0.02, 0.24))
    this.legs = [-1, 1].map((s) => mk('leg', this.hips, s * 0.13, -0.06, -0.32))
    this.tail = mk('tail', this.hips, 0, 0.1, -0.48)
    const eye = new THREE.MeshPhysicalMaterial({ color: '#b6d53a', roughness: 0.08, clearcoat: 1, emissive: '#55700a', emissiveIntensity: 0.4 }), blk = new THREE.MeshPhysicalMaterial({ color: '#050505', roughness: 0.05, clearcoat: 1 })
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.041, 20, 16), eye); e.position.set(s * 0.07, 0.022, 0.13)
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), blk); p.scale.set(0.62, 0.95, 0.5); p.position.set(s * 0.068, 0.022, 0.157)
      const hi = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff' })); hi.position.set(s * 0.068 + 0.011, 0.038, 0.172)
      this.head.add(e, p, hi)
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#d8707a', roughness: 0.3, clearcoat: 0.6 })); nose.scale.set(1.25, 0.8, 0.7); nose.position.set(0, -0.018, 0.196); this.head.add(nose)
    const wm = new THREE.MeshBasicMaterial({ color: '#fff' })
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0022, 0.22, 4).translate(0, 0.11, 0), wm); w.position.set(s * 0.055, -0.05 + i * 0.012, 0.16); w.rotation.set(0.15, 0, -s * (1.85 - i * 0.2)); this.head.add(w) }
    this.root.visible = false
  }
}
export class Cats {
  constructor(scene, fx) {
    this.fx = fx
    this.uni = { uT: { value: 0 } }
    const geo = parts(), mats = {}
    for (const k of Object.keys(geo)) mats[k] = furMat(this.uni, k)
    mats.shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    this.cats = [0, 1].map(() => [0, 1].map(() => { const c = new Cat(geo, this.uni, mats); scene.add(c.root); return c }))
    this.w = { x: 0, z: 0 }; this.v = new THREE.Vector3()
  }
  update(race, rolls, dt, t) {
    this.uni.uT.value = t
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
      const c = this.cats[k][j], a = race.teams[k], s = a.cats[j], R = rolls[k].root
      c.root.visible = !!s
      if (!s) continue
      const T = GIFTS.mid.catTime, tt = s.t, size = 5.2, r = a.mode === 'core' ? 3.4 : a.r * R.scale.y, two = a.cats.length > 1 ? (j ? 1.9 : -1.9) : 0
      // 进场 0.7 秒：从路边一个大跳；离场同理
      const inn = smooth(0, 0.7, tt), out = smooth(T - 0.55, T, tt), on = inn * (1 - out)
      const h = R.rotation.y, lean = 0.5
      const px = R.position.x + Math.cos(h) * two + Math.sin(h) * r * 0.42, pz = R.position.z - Math.sin(h) * two + Math.cos(h) * r * 0.42, py = R.position.y + r * 0.9 + size * 0.3
      const side = s.side * (out > 0 ? -1 : 1)
      toWorld(a.s + 5, side * 17, this.w)
      const air = Math.sin(Math.PI * (out > 0 ? out : inn)) * 7
      c.root.position.set(lerp(this.w.x, px, on), lerp(R.position.y - a.r + 1.5, py, on) + air * (on < 1 ? 1 : 0), lerp(this.w.z, pz, on))
      c.root.scale.setScalar(size)
      const fast = Math.sin(tt * 26), busy = on > 0.97 ? 1 : 0
      c.root.rotation.set(0, h + (1 - on) * -side * 1.3, 0)
      c.hips.rotation.set(busy ? lean + Math.sin(tt * 13) * 0.05 : -0.35 * (1 - on), 0, busy ? Math.sin(tt * 9) * 0.1 : 0)
      c.hips.position.y = busy ? Math.abs(Math.sin(tt * 13)) * 0.04 : 0
      c.arms[0].rotation.x = busy ? -0.95 + fast * 0.75 : -1.5; c.arms[1].rotation.x = busy ? -0.95 - fast * 0.75 : -1.5
      c.legs[0].rotation.x = busy ? 0.25 + Math.sin(tt * 20) * 0.35 : 0.9; c.legs[1].rotation.x = busy ? 0.25 - Math.sin(tt * 20) * 0.35 : 0.9
      c.head.rotation.set(busy ? -0.42 + Math.sin(tt * 13 + 1) * 0.1 : -0.1, busy ? Math.sin(tt * 4) * 0.35 : 0, busy ? Math.sin(tt * 6.5) * 0.16 : 0)
      c.tail.rotation.x = 0.25
      if (busy && a.mode === 'roll') {
        this.v.set(px + Math.sin(h) * r * 0.55, py - size * 0.32, pz + Math.cos(h) * r * 0.55)
        this.fx.shreds(k, this.v, a.v, dt * 48)
      }
    }
  }
}
