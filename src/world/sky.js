import * as THREE from 'three'
import { fbm, noise, smooth } from '../util.js'

const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`

export function sunDir(t) {
  // 太阳在山下方向（+z），正面打亮朝镜头滚来的纸卷
  const { az, el } = t.sun
  return new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
}

export class Sky {
  constructor(scene) {
    this.uni = {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSunC: { value: new THREE.Color() }, uCloud: { value: 0.5 }, uT: { value: 0 }, uGround: { value: new THREE.Color() },
    }
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: this.uni,
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position.z=gl_Position.w*.9999;}',
      fragmentShader: /* glsl */`varying vec3 vD;uniform vec3 uSun,uZen,uHor,uSunC,uGround;uniform float uCloud,uT;${NOISE}
      void main(){
        vec3 d=normalize(vD);float y=max(d.y,0.),sd=max(dot(d,uSun),0.);
        vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.75,y),.62));
        c+=uSunC*(pow(sd,7.)*.16+pow(sd,90.)*.5+smoothstep(.9994,.9998,sd)*60.);
        if(d.y>.015){
          vec2 p=d.xz/(d.y+.16)*1.25+uT*.006;vec2 sp=uSun.xz*.16;
          float w=fbm(p*.9+3.);float n=fbm(p+w*.9);
          float den=smoothstep(1.-uCloud-.06,1.-uCloud+.26,n);
          float lit=1.-smoothstep(0.,.35,fbm(p+sp+w*.9)-(1.-uCloud)+.05)*.62;
          vec3 cc=mix(uZen*.42+uHor*.34,uSunC*1.25+.12,lit);
          cc+=uSunC*pow(sd,5.)*(1.-den)*.9;
          c=mix(c,mix(uHor,cc,smoothstep(.0,.2,d.y)),den*smoothstep(.015,.13,d.y)*.95);
        }
        c=mix(c,uGround,smoothstep(.0,-.08,d.y));
        gl_FragColor=vec4(c,1.);}`,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
    scene.add(this.mesh)
    this.scene = scene
    this.sun = new THREE.DirectionalLight('#fff', 4)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(3072, 3072)
    const c = this.sun.shadow.camera
    c.left = -42; c.right = 42; c.top = 52; c.bottom = -52; c.near = 10; c.far = 300
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 0.35)
    scene.add(this.sun, this.sun.target, this.hemi)
    this.mount = new THREE.Mesh(mountainGeo(0), mountainMat(this.uni))
    this.mount.frustumCulled = false
    scene.add(this.mount)
    this.geos = [this.mount.geometry]
  }
  apply(t, renderer) {
    const sunC = new THREE.Color(t.sun.color), hor = new THREE.Color(t.horizon), u = this.uni
    this.dir = sunDir(t)
    u.uSun.value.copy(this.dir); u.uZen.value.set(t.zenith); u.uHor.value.copy(hor); u.uSunC.value.copy(sunC); u.uCloud.value = t.cloud
    u.uGround.value.set(t.mount.low).lerp(hor, 0.45)
    this.sun.color.copy(sunC); this.sun.intensity = t.sun.power
    this.hemi.color.set(t.zenith).lerp(hor, 0.5); this.hemi.groundColor.set(t.dust)
    this.scene.fog = new THREE.FogExp2(hor.getHex(), t.fog)
    const g = t.mount.mesa
    this.geos[g] ||= mountainGeo(g)
    this.mount.geometry = this.geos[g]
    const m = this.mount.material.uniforms
    m.uRock.value.set(t.mount.rock); m.uLow.value.set(t.mount.low); m.uSnow.value = t.mount.snow
    // 用同一片天空烘焙环境光，金属和瓷面才会映出这一局的天
    this.env?.dispose()
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), clone = new THREE.Mesh(this.mesh.geometry, this.mesh.material)
    s.add(clone)
    this.env = pm.fromScene(s, 0, 0.1, 10)
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = t.env
    pm.dispose()
  }
  update(cam, focus, time, groundY) {
    this.uni.uT.value = time
    this.mesh.position.copy(cam.position)
    this.sun.target.position.copy(focus)
    this.sun.position.copy(focus).addScaledVector(this.dir, 150)
    this.mount.position.set(focus.x, groundY - 30, focus.z)
  }
}

function mountainGeo(mesa) {
  const A = 340, R = 40, pos = [], idx = []
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2, t = j / R, rad = 330 + t * t * 1900 + t * 260
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad, nx = Math.cos(a) * (3 + t * 3) + 20, nz = Math.sin(a) * (3 + t * 3) + 20
    let h
    if (mesa) {
      const m = fbm(x * 0.0032 + 9, z * 0.0032, 3)
      h = (smooth(0.02, 0.07, m) * 130 + smooth(0.16, 0.2, m) * 120) * (0.3 + t) + fbm(x * 0.02, z * 0.02, 3) * 18
    } else {
      let s = 0, amp = 1, f = 0.9, w = 1
      for (let k = 0; k < 6; k++) { const n = 1 - Math.abs(noise((nx + k * 7) * f, nz * f)); s += n * n * amp * w; w = Math.min(1, n * n * 1.4); amp *= 0.5; f *= 2.05 }
      h = (s - 0.55) * 300 * smooth(0.02, 0.6, t)
    }
    h *= 1 - smooth(0.88, 1, t) * 0.7
    pos.push(x, h - 40 - 0.2 * Math.max(-420, Math.min(420, z)), z)
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const q = j * (A + 1) + i; idx.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}
const mountainMat = (sky) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, fog: false,
  uniforms: { ...sky, uRock: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSnow: { value: 0.3 } },
  vertexShader: 'varying vec3 vP,vN;varying float vDist;void main(){vP=position;vN=normal;vec4 m=modelViewMatrix*vec4(position,1.);vDist=length(m.xyz);gl_Position=projectionMatrix*m;}',
  fragmentShader: /* glsl */`varying vec3 vP,vN;varying float vDist;uniform vec3 uSun,uHor,uZen,uSunC,uRock,uLow;uniform float uSnow;${NOISE}
  void main(){
    vec3 n=normalize(vN);if(n.y<0.)n=-n;
    float d1=fbm(vP.xz*.035+vP.y*.02),d2=fbm(vP.zy*.05+7.);
    n=normalize(n+vec3(d1-.5,0.,d2-.5)*1.1);
    float h=vP.y/270.;
    vec3 c=mix(uLow,uRock,smoothstep(.02,.2,h+(d1-.5)*.22));
    c*=.65+.7*mix(d1,fbm(vec2(vP.y*.09,d2*2.)),.5);
    c=mix(c,vec3(.92,.95,1.),smoothstep(uSnow-.05,uSnow+.1,h+(d1-.5)*.35)*smoothstep(.34,.56,n.y));
    float l=max(dot(n,uSun),0.);
    c*=uSunC*l*1.25+mix(uHor,uZen,.5)*.5;
    c=mix(c,uHor*.97,clamp(1.-exp(-vDist*.00068),0.,.9)*(1.-smoothstep(.0,1.3,h)*.35));
    gl_FragColor=vec4(c,1.);}`,
})
