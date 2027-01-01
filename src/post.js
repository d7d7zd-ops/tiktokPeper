import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

/** HDR 渲染 → 辉光 → 一次性完成：速度径向模糊、色调映射、分级、暗角、颗粒 */
export class Post {
  constructor(renderer, scene, cam) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.c = new EffectComposer(renderer, rt)
    this.c.addPass(new RenderPass(scene, cam))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.7, 1.15)
    this.c.addPass(this.bloom)
    this.f = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uT: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: 0 }, uExp: { value: 1.12 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uBlur,uT,uFlash,uExp;uniform vec3 uTint;
      vec3 neutral(vec3 c){float s=.8-.04,d=.15;float x=min(c.r,min(c.g,c.b));float o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<s)return c;float k=1.-s;float np=1.-k*k/(p+k-s);c*=np/p;float g=1.-1./(d*(p-np)+1.);return mix(c,vec3(np),g);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 d=vUv-vec2(.5,.56);float r=length(d*vec2(.8,1.));
        float k=uBlur*smoothstep(.3,.75,r)*.05;float j=h(gl_FragCoord.xy)*.6;
        vec3 c=vec3(0.);for(int i=0;i<7;i++)c+=texture2D(tDiffuse,vUv-d*k*((float(i)+j)/6.)).rgb;c/=7.;
        c*=uExp*uTint;
        c=neutral(c);
        float l=dot(c,vec3(.25,.66,.09));
        c=mix(vec3(l),c,1.12);                          // 一点饱和度
        c=mix(c,c*c*(3.-2.*c),.16);                     // 轻 S 曲线
        c+=vec3(.012,.006,-.006)*smoothstep(.3,.9,l)-vec3(.004,.0,-.008)*(1.-l);
        c*=1.-smoothstep(.42,1.,r)*.34;
        c=mix(c,vec3(1.),uFlash);
        c=pow(max(c,0.),vec3(1./2.2));
        c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*.018;
        gl_FragColor=vec4(c,1.);}`,
    })
    this.c.addPass(this.f)
  }
  size(w, h, pr) { this.c.setPixelRatio(pr); this.c.setSize(w, h); this.bloom.resolution.set(w * pr / 2, h * pr / 2) }
  render(dt, t, blur, flash) { const u = this.f.uniforms; u.uT.value = t; u.uBlur.value = blur; u.uFlash.value = flash; this.c.render(dt) }
}
