import { clamp } from './util.js'

/* 全部声音现场合成，没有外部音频文件。首次点击页面后才会出声（浏览器限制）。 */
const midi = (n) => 440 * 2 ** ((n - 69) / 12)
// 原创的加洛普舞曲小循环：低音-和弦“嘣恰嘣恰”+ 蹦跳旋律
const BASS = [36, 43, 36, 43, 41, 48, 41, 48, 43, 38, 43, 38, 36, 43, 36, 31]
const CHORD = [[60, 64, 67], [60, 64, 67], [65, 69, 72], [65, 69, 72], [62, 67, 71], [62, 67, 71], [60, 64, 67], [60, 64, 67]]
const LEAD = [76, 0, 79, 76, 72, 0, 67, 0, 69, 72, 76, 72, 69, 0, 0, 0, 77, 0, 81, 77, 74, 0, 69, 0, 71, 74, 79, 74, 71, 0, 67, 0, 76, 0, 79, 76, 72, 0, 67, 0, 69, 72, 77, 76, 74, 0, 0, 0, 71, 74, 77, 79, 83, 0, 79, 0, 84, 0, 79, 0, 72, 0, 0, 0]

export class Audio {
  constructor() { this.sfxOn = true; this.musicOn = true; this.step = 0; this.next = 0; this.tempo = 152 }
  unlock() {
    if (this.ctx) { this.ctx.resume(); return }
    const C = window.AudioContext || window.webkitAudioContext
    if (!C) return
    const c = this.ctx = new C()
    const comp = c.createDynamicsCompressor(); comp.connect(c.destination)
    this.master = c.createGain(); this.master.gain.value = 0.75; this.master.connect(comp)
    this.music = c.createGain(); this.music.gain.value = 0.2; this.music.connect(this.master)
    this.sfx = c.createGain(); this.sfx.connect(this.master)
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.rumble = this.loop('lowpass', 110, 0); this.wind = this.loop('bandpass', 700, 0); this.crowd = this.loop('bandpass', 950, 0)
    this.next = c.currentTime + 0.1
  }
  loop(type, f, g) {
    const c = this.ctx, s = c.createBufferSource(), q = c.createBiquadFilter(), a = c.createGain()
    s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); q.type = type; q.frequency.value = f; q.Q.value = type === 'lowpass' ? 1 : 0.7; a.gain.value = g
    s.connect(q); q.connect(a); a.connect(this.sfx); s.start()
    return { f: q.frequency, g: a.gain }
  }
  tone(f0, f1, dur, { type = 'sine', vol = 0.3, at = 0, out = this.sfx, attack = 0.005 } = {}) {
    if (!this.ctx) return
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02)
    return o
  }
  hiss(f0, f1, dur, { vol = 0.3, q = 1, at = 0, type = 'bandpass', out = this.sfx } = {}) {
    if (!this.ctx) return
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02)
  }
  play(name, p = 1) {
    if (!this.ctx || !this.sfxOn) return
    const T = (...a) => this.tone(...a), H = (...a) => this.hiss(...a)
    switch (name) {
      case 'join': T(520, 780, 0.09, { type: 'triangle', vol: 0.12 }); break
      case 'small': [0, 4, 7, 12].forEach((n, i) => T(midi(72 + n), midi(72 + n), 0.16, { type: 'triangle', vol: 0.2, at: i * 0.05 })); H(900, 3500, 0.5, { vol: 0.18 }); break
      case 'cat': { // 喵呜：滑音 + 共鸣
        for (const [k, v] of [[1, 0.24], [2.01, 0.13], [3.02, 0.08]]) { const o = T(430 * k, 300 * k, 0.75, { type: 'sawtooth', vol: v * 0.5, attack: 0.08 }); if (o) { o.frequency.cancelScheduledValues(0); const t = this.ctx.currentTime; o.frequency.setValueAtTime(430 * k, t); o.frequency.linearRampToValueAtTime(820 * k, t + 0.22); o.frequency.exponentialRampToValueAtTime(360 * k, t + 0.74) } }
        for (let i = 0; i < 16; i++) H(2600, 1300, 0.09, { vol: 0.22, q: 2, at: 0.8 + i * 0.27 * 0.9 }); break
      }
      case 'throw': T(300, 900, 0.35, { type: 'triangle', vol: 0.16 }); break
      case 'slip': T(1500, 220, 0.9, { type: 'triangle', vol: 0.26 }); H(1800, 500, 0.7, { vol: 0.2, q: 3 }); break
      case 'suck': T(190, 70, 0.14, { vol: 0.6 }); H(500, 1600, 0.3, { vol: 0.3, q: 3 }); break
      case 'pop': T(160, 900, 0.09, { type: 'triangle', vol: 0.5 }); T(700, 120, 0.16, { vol: 0.5, at: 0.08 }); break
      case 'chili': H(300, 3200, 0.5, { vol: 0.5 }); H(1400, 260, 2.2, { vol: 0.45, at: 0.35, type: 'lowpass' }); T(90, 240, 0.8, { type: 'sawtooth', vol: 0.2 }); break
      case 'cloud': H(1600, 50, 1.9, { vol: 0.9, type: 'lowpass' }); T(75, 28, 1.5, { vol: 0.6 }); H(5000, 3800, 3.5, { vol: 0.09, at: 0.4, type: 'highpass' }); break
      case 'big': T(70, 260, 1.1, { type: 'sawtooth', vol: 0.3, attack: 0.1 }); T(140, 520, 1.1, { type: 'square', vol: 0.1, attack: 0.1 }); H(200, 2600, 1.1, { vol: 0.3 }); T(95, 30, 0.9, { vol: 0.9, at: 1.05 }); H(900, 60, 0.9, { vol: 0.7, at: 1.05, type: 'lowpass' }); break
      case 'crush': T(140, 28, 0.6, { vol: 0.95 }); H(2200, 90, 0.55, { vol: 0.7, type: 'lowpass' }); T(900, 120, 0.4, { type: 'square', vol: 0.08 }); break
      case 'smash': H(1900, 300, 0.25, { vol: 0.4 * p, q: 0.8 }); for (let i = 0; i < 4; i++) T(300 + Math.random() * 500, 120, 0.08, { type: 'square', vol: 0.09 * p, at: Math.random() * 0.14 }); break
      case 'land': T(105, 34, 0.38, { vol: 0.75 * p }); H(600, 80, 0.3, { vol: 0.4 * p, type: 'lowpass' }); break
      case 'hop': T(210, 560, 0.17, { type: 'triangle', vol: 0.22 }); T(130, 60, 0.1, { vol: 0.3 }); break
      case 'bump': T(170, 60, 0.16, { vol: 0.4 * p }); break
      case 'core': [67, 63, 60, 55].forEach((n, i) => T(midi(n), midi(n) * 0.96, 0.3, { type: 'sawtooth', vol: 0.15, at: i * 0.22 })); break
      case 'low': T(880, 880, 0.1, { type: 'square', vol: 0.1 }); T(880, 880, 0.1, { type: 'square', vol: 0.1, at: 0.18 }); break
      case 'steal': H(700, 4200, 0.8, { vol: 0.35, q: 2 }); T(300, 900, 0.5, { type: 'triangle', vol: 0.18 }); break
      case 'revive': case 'lead': [60, 67, 72].forEach((n, i) => T(midi(n), midi(n), 0.22, { type: 'sawtooth', vol: 0.12, at: i * 0.08 })); break
      case 'tick': T(660, 660, 0.14, { type: 'square', vol: 0.16 }); break
      case 'go': T(1320, 1320, 0.5, { type: 'square', vol: 0.18 }); H(400, 3000, 0.8, { vol: 0.3 }); this.cheer(1.4); break
      case 'win': [60, 64, 67, 72, 67, 72, 76].forEach((n, i) => { T(midi(n), midi(n), i === 6 ? 1 : 0.2, { type: 'sawtooth', vol: 0.17, at: i * 0.13 }); T(midi(n - 12), midi(n - 12), i === 6 ? 1 : 0.2, { type: 'square', vol: 0.09, at: i * 0.13 }) })
        // 收尾：冲水声
        H(500, 1500, 1.2, { vol: 0.3, at: 1.2 }); H(1500, 130, 2.4, { vol: 0.45, at: 2.2, q: 1.6 }); this.cheer(5); break
    }
  }
  cheer(sec) { this.cheerT = Math.max(this.cheerT || 0, sec) }
  update(dt, race, phase) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const on = this.sfxOn ? 1 : 0, v = Math.max(race.teams[0].v, race.teams[1].v), t = c.currentTime, air = race.teams.every((a) => a.air)
    this.rumble.g.setTargetAtTime(on * (air ? 0.05 : 0.62) * clamp(v / 18), t, 0.06); this.rumble.f.setTargetAtTime(60 + v * 5, t, 0.1)
    this.wind.g.setTargetAtTime(on * clamp(v / 22) ** 2 * 0.07 * (1 + Math.max(race.teams[0].wind, race.teams[1].wind)), t, 0.2)
    this.cheerT = Math.max(0, (this.cheerT || 0) - dt)
    this.crowd.g.setTargetAtTime(on * (0.035 + Math.min(1, this.cheerT) * 0.17) * (0.8 + 0.2 * Math.sin(t * 9)), t, 0.15)
    this.music.gain.setTargetAtTime(this.musicOn ? 0.2 : 0, t, 0.05)
    // 冲刺阶段音乐加速
    const far = Math.max(race.teams[0].s, race.teams[1].s) / 2800
    this.tempo = phase === 'race' ? 150 + (far > 0.8 ? 26 : far * 10) : 132
    while (this.next < t + 0.12) { this.beat(this.next - t); this.next += 30 / this.tempo; if (this.next < t) this.next = t }
  }
  beat(at) { // 每步是一个八分音符
    const i = this.step++, out = this.music, a = Math.max(0, at), bar = (i >> 3) % 8
    if (i % 2 === 0) { const b = BASS[(bar * 2 + ((i >> 2) & 1)) % 16]; this.tone(midi(b), midi(b), 0.2, { type: 'triangle', vol: 0.75, at: a, out }); this.tone(120, 42, 0.1, { vol: 0.55, at: a, out }) } else {
      for (const n of CHORD[bar]) this.tone(midi(n), midi(n), 0.09, { type: 'sawtooth', vol: 0.13, at: a, out }); this.hiss(6000, 4000, 0.05, { vol: 0.3, at: a, out })
    }
    const l = LEAD[i % 64], rest = (i >> 6) % 3 === 2 // 每三遍让旋律歇一遍
    if (l && !rest) { this.tone(midi(l), midi(l), 0.17, { type: 'square', vol: 0.14, at: a, out }); this.tone(midi(l + 12), midi(l + 12), 0.08, { type: 'triangle', vol: 0.16, at: a, out }) }
  }
}
