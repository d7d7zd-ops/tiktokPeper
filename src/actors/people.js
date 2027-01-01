import * as THREE from 'three'
import { clamp, damp, lerp, rng, smooth } from '../util.js'
import { RACE, FLOW, TEAM } from '../config.js'
import { baseY, centerX, groundY, heading, roadY, toWorld } from '../world/track.js'
import { limb, meshSDF, smin, sphere } from './sdf.js'

/* 小人：一整块 SDF 网格，四肢在顶点着色器里弯，衣服和五官在片元里按静止坐标画。 */
function humanGeo(res) {
  const body = (x, y, z) => {
    const q = x * 0.66
    let d = limb(q, y, z, [0, 0.53, 0], [0, 0.6, 0.004], 0.058, 0.052)
    d = smin(d, limb(q, y, z, [0, 0.62, 0.004], [0, 0.765, -0.002], 0.052, 0.066), 0.05)
    d = smin(d, limb(x, y, z, [0, 0.8, 0], [0, 0.87, 0.004], 0.033, 0.03), 0.04)
    d = smin(d, sphere(x, y, z, 0, 0.925, 0.006, 0.068, 0.9, 1.14, 1), 0.02)
    d = smin(d, sphere(x, y, z, 0, 0.917, 0.076, 0.012), 0.014) // 鼻子
    d = smin(d, sphere(x, y, z, 0, 0.947, -0.012, 0.073, 0.93, 1.06, 1), 0.012) // 头发
    return d
  }
  const f = (x0, y, z) => {
    const x = Math.abs(x0)
    let d = body(x0, y, z)
    let l = limb(x, y, z, [0.05, 0.51, 0], [0.056, 0.275, 0.006], 0.056, 0.038)
    l = smin(l, limb(x, y, z, [0.056, 0.275, 0.006], [0.058, 0.06, -0.008], 0.039, 0.025), 0.02)
    l = smin(l, limb(x, y, z, [0.058, 0.03, -0.022], [0.064, 0.022, 0.06], 0.031, 0.025), 0.02)
    d = smin(d, l, 0.03)
    let a = limb(x, y, z, [0.112, 0.79, 0], [0.158, 0.625, -0.004], 0.037, 0.028)
    a = smin(a, limb(x, y, z, [0.158, 0.625, -0.004], [0.18, 0.47, 0.01], 0.028, 0.021), 0.02)
    a = smin(a, sphere(x, y, z, 0.184, 0.44, 0.014, 0.028, 0.8, 1.2, 1), 0.02)
    return smin(d, a, 0.025)
  }
  const g = meshSDF(f, [-0.24, -0.03, -0.11], [0.24, 1.05, 0.13], res), p = g.attributes.position, w = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ax = Math.abs(x), s = Math.sign(x)
    const armLine = lerp(0.115, 0.14, clamp((0.79 - y) / 0.3)) - 0.022 // 手臂与躯干分界
    const arm = y < 0.84 && y > 0.38 ? smooth(armLine - 0.012, armLine + 0.014, ax) : 0
    w[i * 4] = s * (1 - arm) * (y < 0.54 ? smooth(0.54, 0.47, y) : 0)
    w[i * 4 + 1] = (1 - arm) * (y < 0.33 ? smooth(0.31, 0.24, y) : 0)
    w[i * 4 + 2] = s * arm
    w[i * 4 + 3] = arm * smooth(0.665, 0.59, y)
  }
  g.setAttribute('aW', new THREE.BufferAttribute(w, 4))
  return g
}
const BEND = /* glsl */`
attribute vec4 aW;attribute vec4 iA;attribute vec3 iSkin,iHair,iShirt;uniform float uT;
varying vec3 vRest,vSkin,vHair,vShirt;varying float vNum;
vec3 rx(vec3 p,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p.yz=mat2(c,s,-s,c)*p.yz;return p+o;}
vec3 rz(vec3 p,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p.xy=mat2(c,s,-s,c)*p.xy;return p+o;}
void pose(inout vec3 p,inout vec3 n){
  float ph=uT*iA.y+iA.x,mode=iA.z;
  float sL=sign(aW.x),l=abs(aW.x),sA=sign(aW.z),a=abs(aW.z);
  float run=1.-step(.5,mode),cheer=step(.5,mode)*(1.-step(1.5,mode)),flail=step(1.5,mode);
  float c=sin(ph+(sL>0.?0.:3.14159)),c2=cos(ph+(sL>0.?0.:3.14159));
  float hip=run*(c*.85-.22)+flail*c*1.1;
  float knee=run*(.55+.75*max(0.,c2))+flail*(.7+.6*c2);
  vec3 K=vec3(sL*.056,.275,.004),H=vec3(sL*.05,.5,0.);
  p=rx(p,K,knee*aW.y);n=rx(n,vec3(0),knee*aW.y);
  p=rx(p,H,hip*l);n=rx(n,vec3(0),hip*l);
  float s=sin(ph+(sA>0.?3.14159:0.));
  float elbow=run*-1.55+cheer*(-.35-.3*s)+flail*-.6;
  float sh=run*s*.95+flail*0.;
  float lift=cheer*(2.45+.35*sin(ph*1.3+sA))+flail*(1.7+.9*sin(ph*1.7+sA*2.));
  vec3 E=vec3(sA*.158,.625,0.),S=vec3(sA*.11,.785,0.);
  p=rx(p,E,elbow*aW.w);n=rx(n,vec3(0),elbow*aW.w);
  p=rx(p,S,sh*a);n=rx(n,vec3(0),sh*a);
  p=rz(p,S,sA*lift*a);n=rz(n,vec3(0),sA*lift*a);
  float up=smoothstep(.46,.56,position.y);
  float lean=run*.16*max(up,a);p=rx(p,vec3(0,.5,0),lean);n=rx(n,vec3(0),lean);
  p.y+=run*abs(cos(ph))*.045+cheer*max(0.,sin(ph))*.16*iA.w;
}`
const patch = (m, uni, depth) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uni.uT
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND)
      .replace('#include <beginnormal_vertex>', depth ? '#include <beginnormal_vertex>' : 'vec3 objectNormal=normal;vec3 pp=position;pose(pp,objectNormal);')
      .replace('#include <begin_vertex>', depth ? 'vec3 transformed=position;vec3 nn=vec3(0.,1.,0.);pose(transformed,nn);' : 'vec3 transformed=pp;vRest=position;vSkin=iSkin;vHair=iHair;vShirt=iShirt;vNum=iA.w;')
    if (depth) return
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vRest,vSkin,vHair,vShirt;varying float vNum;
      float bx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;return step(max(d.x,d.y),0.);}`)
      .replace('#include <map_fragment>', /* glsl */`
      vec3 r=vRest;float ax=abs(r.x);vec3 c=vSkin;
      float arm=step(mix(.1,.122,clamp((.79-r.y)/.3,0.,1.)),ax);
      if(r.y>.5&&r.y<.825&&arm<.5)c=vShirt;
      if(arm>.5&&r.y>.68&&r.y<.84)c=r.y<.695?vec3(.95):vShirt;
      if(r.y<.815&&r.y>.8&&arm<.5)c=vec3(.95);
      if(arm<.5&&r.y<.525&&r.y>.36)c=ax>.088&&r.y<.5?vec3(.95):vShirt*.28;
      if(r.y<.13)c=vec3(.93);if(r.y<.058)c=r.y<.016?vec3(.95):vShirt*.75;
      if(vNum>.5&&r.y>.5&&r.y<.8&&arm<.5){vec2 q=vec2(r.z>0.?r.x:-r.x,r.y-.685);float k=0.;
        if(vNum<1.5)k=bx(q,vec2(0.,0.),vec2(.0095,.05))+bx(q,vec2(-.012,.037),vec2(.012,.009));
        else k=bx(q,vec2(0.,.042),vec2(.026,.009))+bx(q,vec2(0.),vec2(.026,.009))+bx(q,vec2(0.,-.042),vec2(.026,.009))+bx(q,vec2(.018,.021),vec2(.009,.028))+bx(q,vec2(-.018,-.021),vec2(.009,.028));
        c=mix(c,vec3(1.),min(k,1.));}
      if(r.y>.845){
        float hl=.962-smoothstep(.0,.07,-r.z+.02)*.085;
        if(r.y>hl)c=vHair;
        if(vNum>.5&&r.y>.945&&r.y<.967)c=mix(vShirt,vec3(1.),step(.963,r.y)+step(r.y,.949));
        if(r.z>.03){vec2 e=vec2(ax-.0255,r.y-.932);float d=length(e*vec2(1.,.8));if(d<.0135)c=vec3(.97);if(d<.0075)c=vec3(.03);
          if(abs(e.y-.0205)<.0035&&abs(e.x)<.014)c=vHair*.7;
          vec2 m=vec2(r.x,r.y-.897);if(length(m*vec2(1.,1.5))<.019&&m.y<.004)c=m.y>-.001?vec3(.96):vec3(.32,.05,.05);}
      }
      diffuseColor.rgb=c;`)
  }
  m.customProgramCacheKey = () => 'people' + depth
}
const SKIN = ['#f3cba9', '#e0a87e', '#c58757', '#8f5a36', '#5d3822', '#f7d9c0'], HAIR = ['#1b1512', '#3b2415', '#7a4a22', '#c79a4b', '#8f2f1c', '#d9d4cc']

export class People {
  constructor(scene, cap, res) {
    const g = humanGeo(res)
    this.cap = cap
    this.uni = { uT: { value: 0 } }
    const at = (k, n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); g.setAttribute(k, b); return b }
    this.a = at('iA', 4); this.skin = at('iSkin', 3); this.hair = at('iHair', 3); this.shirt = at('iShirt', 3)
    const m = new THREE.MeshStandardMaterial({ roughness: 0.72 }); patch(m, this.uni, false)
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patch(d, this.uni, true)
    this.mesh = new THREE.InstancedMesh(g, m, cap)
    this.mesh.customDepthMaterial = d
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.M = new THREE.Matrix4(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < cap; i++) this.hide(i)
    scene.add(this.mesh)
  }
  hide(i) { this.mesh.setMatrixAt(i, this.zero); this.mesh.instanceMatrix.needsUpdate = true }
  look(i, seed, shirt) {
    const r = rng(seed), c = new THREE.Color()
    c.set(SKIN[(r() * SKIN.length) | 0]).toArray(this.skin.array, i * 3); c.set(HAIR[(r() * HAIR.length) | 0]).toArray(this.hair.array, i * 3); c.set(shirt).toArray(this.shirt.array, i * 3)
    this.skin.needsUpdate = this.hair.needsUpdate = this.shirt.needsUpdate = true
  }
  /** pose: 0 跑 1 欢呼 2 乱舞 */
  set(i, mat, phase, speed, pose, num) { this.mesh.setMatrixAt(i, mat); this.a.setXYZW(i, phase, speed, pose, num) }
  flush(t) { this.uni.uT.value = t; this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true }
}

const ROWS = [0.1, -0.34, 0.56, -0.75, 1.0], PER = 6
/** 每队骑在纸卷上的观众。位置不够（纸太细）时跳到地上跟跑。 */
export class Riders {
  constructor(scene) {
    this.people = new People(scene, FLOW.maxRiders * 2, 0.0165)
    this.slots = [0, 1].map(() => Array.from({ length: FLOW.maxRiders }, () => null))
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.w = { x: 0, z: 0 }
  }
  reset(players) { for (let t = 0; t < 2; t++) { this.slots[t].fill(null); for (const p of players.team(t)) this.add(t, p, true) } }
  add(t, p, quiet) {
    for (let k = 0; k < 2; k++) { const o = this.slots[k].findIndex((s) => s?.p === p); if (o >= 0) { if (k === t) return; this.slots[k][o] = null } }
    let i = this.slots[t].findIndex((s) => !s)
    if (i < 0) { // 满员：换下贡献最低的
      let low = Infinity
      this.slots[t].forEach((s, j) => { const sc = s.p.score + (s.age < 6 ? 1e6 : 0); if (sc < low) { low = sc; i = j } })
    }
    this.slots[t][i] = { p, age: quiet ? 5 : 0, ground: 0, toss: 0, tv: 0, jit: Math.random(), pos: new THREE.Vector3(), flash: 0 }
    this.people.look(t * FLOW.maxRiders + i, p.seed, TEAM[t].hex)
  }
  find(p) { for (const s of this.slots) for (const r of s) if (r?.p === p) return r }
  /** 把一队的人颠起来 */
  bounce(t, power) { for (const s of this.slots[t]) if (s) s.tv = Math.max(s.tv, power * (5 + Math.random() * 6)) }
  cheer(p) { const s = this.find(p); if (s) { s.tv = Math.max(s.tv, 5); s.flash = 2.5 } }
  hero(p, sec) { const s = this.find(p); if (s) s.hero = sec }
  update(race, rolls, dt, t, phase) {
    const M = this.people.M
    for (let k = 0; k < 2; k++) {
      const a = race.teams[k], roll = rolls[k], h = roll.root.rotation.y, W = RACE.width * (1 + (a.grow - 1) * 0.5)
      for (let i = 0; i < FLOW.maxRiders; i++) {
        const s = this.slots[k][i], id = k * FLOW.maxRiders + i
        if (!s) { this.people.hide(id); continue }
        s.age += dt; s.flash -= dt
        const col = i % PER, row = (i / PER) | 0, r = a.r
        const u = ((col + 0.5) / PER - 0.5) * W * 0.9 + (s.jit - 0.5) * 0.7 + (row % 2) * 0.4 - 0.2
        const arc = (ROWS[row] * 4.3 + (s.jit - 0.5) * 0.7) / r, catOn = a.cats.some((c) => c.t > 0.6) && row !== 1 && row !== 3
        const wantGround = a.mode === 'core' || Math.abs(arc) > 0.95 || (catOn && Math.abs(u) < 2.4 && row < 3) ? 1 : 0
        s.ground = damp(s.ground, wantGround, 3.5, dt)
        s.tv -= 22 * dt; s.toss = Math.max(0, s.toss + s.tv * dt); if (!s.toss) s.tv = Math.max(0, s.tv)
        // 纸卷上的位置
        const ca = Math.cos(arc), sa = Math.sin(arc), ch = Math.cos(h), sh = Math.sin(h)
        const fx = sh, fz = ch, fwd = sa * r, hgt = ca * r * roll.root.scale.y
        const rx = roll.root.position.x + ch * u + fx * fwd, ry = roll.root.position.y + hgt, rz = roll.root.position.z - sh * u + fz * fwd
        // 地面位置：纸卷两侧与后方
        const side = u < 0 ? -1 : 1, gs = a.s - 3.5 - row * 2.2 - s.jit * 2, gu = a.u + side * (a.mode === 'core' ? 2 + Math.abs(u) * 0.55 : W / 2 + 1.0 + (col % 3) * 0.7)
        toWorld(gs, gu, this.w)
        const g = s.ground, drop = s.age < 0.75 ? (1 - s.age / 0.75) ** 2 * 11 : 0
        const arcUp = Math.sin(g * Math.PI) * 2.5
        this.v.set(lerp(rx, this.w.x, g), lerp(ry, roadY(gs), g) + s.toss + drop + arcUp, lerp(rz, this.w.z, g))
        const air = s.toss > 0.35 || drop > 0.1 || (g > 0.1 && g < 0.9)
        this.e.set(lerp(arc * 0.35, 0, g) + (air ? Math.sin(t * 9 + id) * 0.35 : 0), h + (s.jit - 0.5) * 0.35, air ? Math.cos(t * 8 + id) * 0.3 : 0)
        // 刚送礼的人会变大一阵，自己一眼就能找到
        s.big = damp(s.big || 0, s.hero > 0 ? 1 : 0, 6, dt); s.hero = (s.hero || 0) - dt
        const size = 2.25 * (1 + s.big * 0.75) * (s.age < 0.3 ? s.age / 0.3 : 1)
        M.compose(this.v, this.q.setFromEuler(this.e), this.s.setScalar(size))
        const still = a.v < 1.5, pose = air ? 2 : phase === 'results' && race.winner === k ? 1 : still ? 1 : 0
        // 站在滚筒上脚是往回蹬的
        this.people.set(id, M, s.jit * 6.28, pose === 0 ? (g > 0.5 ? 12 : -13) : 9, pose, k + 1)
        s.pos.copy(this.v); s.pos.y += size * 1.12
      }
    }
    this.people.flush(t)
  }
}

/** 赛道两旁的看客：沿途一撮一撮，起点终点成片。 */
export class Spectators {
  constructor(scene) {
    this.cap = 190
    this.people = new People(scene, this.cap, 0.03)
    this.people.mesh.castShadow = false
    const r = rng(6), C = ['#f2b134', '#3fa66b', '#f4f1ea', '#7b4fa3', '#e8192c', '#1467e6', '#ff7f9f', '#2f3b46', TEAM[0].hex, TEAM[1].hex]
    for (let i = 0; i < this.cap; i++) this.people.look(i, i * 31 + 5, C[(r() * C.length) | 0])
    this.at = new Int32Array(this.cap).fill(-99999)
    this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3()
  }
  reset() { this.at.fill(-99999) }
  /** 位置是格号的纯函数；焦点移动时只改写换了格的人 */
  update(focus, t) {
    const span = 260, step = 2.75, M = this.people.M
    const a0 = Math.floor((focus - 175) / step)
    for (let i = 0; i < this.cap; i++) {
      const cells = this.cap / 2, side = i < cells ? -1 : 1, k = i % cells
      const n = Math.ceil((a0 - k) / cells) * cells + k
      if (this.at[i] === n) continue
      this.at[i] = n
      const r = rng((n * 2 + (side > 0 ? 1 : 0)) * 7919 + 3), s = n * step + r() * 2
      const dense = s > RACE.length - 110 && s < RACE.length + 70 ? 1 : s < 90 && s > -30 ? 0.9 : Math.sin(s * 0.021 + side) > 0.45 ? 0.75 : 0.03
      if (r() > dense) { this.people.hide(i); continue }
      const u = side * (14.3 + r() ** 1.5 * 5), x = centerX(s) + u, y = groundY(x, s) - 0.05
      this.e.set(0, side > 0 ? -1.57 + 0.5 - r() * 0.9 : 1.57 - 0.5 + r() * 0.9, 0)
      M.compose(this.v.set(x, y, s), this.q.setFromEuler(this.e), this.s.setScalar(1.95 + r() * 0.35))
      this.people.set(i, M, r() * 6.28, 7 + r() * 5, 1, 0.3)
    }
    this.people.flush(t)
  }
}
