import './ui/style.css'
import * as THREE from 'three'
import { FLOW, GIFTS, RACE, TEAM } from './config.js'
import { clamp, damp } from './util.js'
import { Race } from './sim/race.js'
import { Crowd } from './sim/crowd.js'
import { Players } from './sim/players.js'
import { baseY, roadY, setTrackSeed, toWorld } from './world/track.js'
import { THEMES } from './world/themes.js'
import { Sky } from './world/sky.js'
import { Terrain } from './world/terrain.js'
import { Gates, Smashables } from './world/props.js'
import { Roll } from './actors/roll.js'
import { Ribbon } from './actors/ribbon.js'
import { Riders, Spectators } from './actors/people.js'
import { Cats } from './actors/cat.js'
import { Gadgets } from './actors/gadgets.js'
import { FX } from './actors/fx.js'
import { Director } from './camera.js'
import { Post } from './post.js'
import { Audio } from './audio.js'
import { Hud, esc } from './ui/hud.js'
import { buildPanel } from './ui/panel.js'

const $ = (id) => document.getElementById(id)
const Q = new URLSearchParams(location.search)
const load = () => { try { return JSON.parse(localStorage.getItem('tpe-opt')) || {} } catch { return {} } }
const PHONE = matchMedia('(pointer:coarse)').matches

class Game {
  constructor() {
    this.opt = { auto: true, size: 46, heat: 1, chat: true, music: true, sfx: true, lang: 'zh', quality: 0, ...load() }
    if (Q.get('lang')) this.opt.lang = Q.get('lang') === 'en' ? 'en' : 'zh'
    this.opt.en = this.opt.lang === 'en'
    this.round = 0; this.themeIndex = clamp(+(Q.get('theme') || 0) | 0, 0, THEMES.length - 1); this.score = [0, 0]; this.streak = 0; this.lastWin = -1
    this.players = new Players(); this.audio = new Audio(); this.time = 0; this.flash = 0; this.slow = 1; this.acc = 0; this.scaleK = PHONE ? 0.7 : 1; this.fpsT = 0; this.fpsN = 0; this.tick = -1
    this.v = new THREE.Vector3(); this.v2 = new THREE.Vector3()
  }
  async boot(step) {
    const nap = (m) => { step(m); return new Promise((r) => setTimeout(r, 16)) }
    this.hud = new Hud($('hud'), $('labels')); this.hud.setLang(this.opt.lang)
    this.layout()
    await nap('正在卷纸…')
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' })
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false
    const s = this.scene = new THREE.Scene()
    this.dir = new Director(); this.post = new Post(r, s, this.dir.cam); this.sky = new Sky(s)
    await nap('正在堆山…'); this.terrain = new Terrain(s)
    await nap('正在叫观众…'); this.fx = new FX(s); this.riders = new Riders(s); this.spect = new Spectators(s)
    await nap('正在找猫…'); this.cats = new Cats(s, this.fx); this.gadgets = new Gadgets(s, this.fx); this.giver = {}
    await nap('正在装马桶圈…'); this.gates = new Gates(s); this.smash = new Smashables(s, this.fx)
    this.rolls = TEAM.map((t, i) => new Roll(s, { ...t, index: i })); this.ribbons = TEAM.map((t, i) => new Ribbon(s, { ...t, index: i }))
    this.crowd = new Crowd((e) => this.input(e))
    for (const k of ['size', 'heat']) this.crowd[k] = this.opt[k]
    this.crowd.enabled = this.opt.auto && Q.get('auto') !== '0'; this.crowd.lang = this.opt.lang
    this.audio.musicOn = this.opt.music; this.audio.sfxOn = this.opt.sfx
    $('hud').classList.toggle('nochat', !this.opt.chat)
    this.panel = buildPanel($('panel'), this)
    await nap('马上开滚…')
    this.newRound()
    this.layout()
    // 一打开就已经在滚：首屏不放等待画面
    this.race.t = FLOW.intro - 3.2
  }
  newRound() {
    const th = this.theme = THEMES[this.themeIndex]
    this.round++
    const seed = +(Q.get('seed') || 0) + this.round * 13 + ((Math.random() * 1e4) | 0)
    setTrackSeed(seed % 997)
    this.players.newRound(this.round)
    this.race = new Race(seed, (e, d) => this.on(e, d || {}))
    for (const t of [0, 1]) this.race.teams[t].members = this.players.count(t)
    this.phase = 'intro'; this.left = 0; this.slow = 1; this.said500 = false; this.tick = -1; this.dir.win = false
    this.sky.apply(th, this.r); this.terrain.apply(th); this.terrain.update(0, 99, this.time)
    for (let i = 0; i < 2; i++) { this.rolls[i].skin(th.skin); this.ribbons[i].skin(th.skin); this.ribbons[i].reset() }
    this.fx.theme(th); this.smash.reset(th, seed); this.gates.place(); this.spect.reset(); this.riders.reset(this.players); this.dir.reset(this.race); this.hud.clear()
    this.panel?.track(this.themeIndex)
  }
  async next(theme = (this.themeIndex + 1) % THEMES.length) {
    if (this.wiping) return
    this.wiping = true
    const w = $('wipe'); w.className = 'in'
    await new Promise((r) => setTimeout(r, 460))
    this.themeIndex = theme; this.newRound(); this.frameOnce(0)
    await new Promise((r) => setTimeout(r, 120))
    w.className = 'out'; setTimeout(() => { w.className = ''; this.wiping = false }, 560)
  }

  /* ============ 唯一的观众事件入口。以后接真实弹幕，只需要往这里送同样格式的事件 ============
     { type:'chat', user:{id,name}, text }  { type:'like', user, count }  { type:'gift', user, gift:'small'|'mid'|'big', count } */
  input(ev) {
    const p = this.players.get(ev.user), race = this.race, racing = this.phase === 'race' && !race.over
    p.round = this.round
    const join = (t) => {
      if (p.team === t) return
      if (p.team >= 0) { if (this.phase === 'race') return; race.teams[p.team].members-- } // 比赛中不能跳槽
      p.team = t; p.score += 1; race.teams[t].members++; this.riders.add(t, p); this.audio.play('join')
    }
    if (ev.type === 'chat') {
      const text = String(ev.text).trim().slice(0, 60), q = text.toLowerCase()
      if (/^(1|红|红队|red)$/.test(q)) join(0)
      else if (/^(2|蓝|蓝队|blue)$/.test(q)) join(1)
      else if (p.team >= 0 && racing) {
        if (/^(3|抢|卷|steal)/.test(q)) race.voteSteal(p.team)
        else if (/^(冲|快|go|fast|加油)/.test(q)) race.vote(p.team, 1)
        else if (/^(稳|慢|省|save|slow)/.test(q)) race.vote(p.team, -1)
        else race.cheer(p.team)
        p.score += 1; this.riders.cheer(p)
      }
      this.hud.chat(p, text, p.team)
      return
    }
    if (p.team < 0) join(this.players.weaker())
    const n = clamp(Math.floor(ev.count || 1), 1, 999)
    if (ev.type === 'like') { race.like(p.team, n); p.score += n * 0.1 }
    if (ev.type === 'gift' && GIFTS[ev.gift]) {
      p.score += GIFTS[ev.gift].points * n
      this.giver[ev.gift + p.team] = esc([...p.name].slice(0, 10).join(''))
      this.riders.cheer(p); this.riders.hero(p, ev.gift === 'small' ? 2.5 : 8); race.gift(p.team, ev.gift, n); this.hud.gift(p, ev.gift, n)
    }
  }
  /** 控制台按钮：找一名该队观众来做这件事 */
  act(a, t) {
    const mem = this.players.team(t), pick = () => mem[(Math.random() * mem.length) | 0] || { id: 'host' + t, name: this.hud.L.you }
    const ensure = (u) => { if (!mem.length) this.input({ type: 'chat', user: u, text: String(t + 1) }); return u }
    if (a === 'join') { for (let i = 0; i < 5; i++) { const v = this.crowd.make(); v.side = t; v.joined = true; this.input({ type: 'chat', user: v, text: String(t + 1) }) } return }
    if (a === 'like') return this.input({ type: 'like', user: ensure(pick()), count: 50 })
    if (GIFTS[a]) return this.input({ type: 'gift', user: ensure(pick()), gift: a, count: 1 })
    const say = { go: ['冲', 'go'], save: ['稳', 'save'], steal: ['3', '3'] }[a][this.opt.lang === 'en' ? 1 : 0]
    for (let i = 0; i < 4; i++) this.input({ type: 'chat', user: ensure(pick()), text: say })
  }
  set(k, v) {
    if (k === 'en') { this.opt.lang = v ? 'en' : 'zh'; this.hud.setLang(this.opt.lang); this.crowd.lang = this.opt.lang; document.title = this.hud.L.title; $('open').textContent = this.hud.L.drawer }
    this.opt[k] = v
    if (k === 'size' || k === 'heat') this.crowd[k] = v
    if (k === 'auto') this.crowd.enabled = v
    if (k === 'chat') $('hud').classList.toggle('nochat', !v)
    if (k === 'music') this.audio.musicOn = v
    if (k === 'sfx') this.audio.sfxOn = v
    if (k === 'quality') { this.scaleK = [PHONE ? 0.7 : 1, 1, 0.6][v]; this.layout() }
    try { localStorage.setItem('tpe-opt', JSON.stringify(this.opt)) } catch { /* 隐私模式下不记忆设置 */ }
  }

  on(e, d) {
    const h = this.hud, L = h.L, A = this.audio, n = (t) => h.team(t), cls = (t) => 't' + t, D = this.dir
    const roll = (t) => this.v.copy(this.rolls[t].root.position)
    const safe = this.phase === 'race' && !this.race.over
    // 帮自己的礼物记在本队名下，坑人的记在对面名下
    const by = (tier, t) => this.giver[tier + t] || L.you
    const show = (t, sec) => { if (safe && D.focusT === null) D.cut(t ? 'front' : 'frontR', sec, t, false) }
    switch (e) {
      case 'start': h.count(L.go); A.play('go'); D.kick(0.5); break
      case 'gift':
        A.play(d.tier === 'big' || d.tier === 'chili' || d.tier === 'cloud' ? d.tier : 'small')
        if (d.tier === 'small') this.fx.burst(d.team, roll(d.team), this.race.teams[d.team].v, 14, 0.7)
        if (d.tier === 'chili') { h.call([...L.chiliCall(n(d.team)), L.thanks(by('chili', d.team))], cls(d.team), 1.9, 2); D.kick(0.6); show(d.team, 3) }
        if (d.tier === 'cloud') { h.call([...L.cloudCall(n(1 - d.team)), L.from(by('cloud', d.team))], 'g', 1.9, 2); show(1 - d.team, 3.4) }
        if (d.tier === 'big') { h.call([...L.bigCall(n(d.team)), L.thanks(by('big', d.team))], cls(d.team), 2, 4); this.fx.burst(d.team, roll(d.team), this.race.teams[d.team].v, 60, 1.4); D.kick(1); this.flash = 0.35; if (safe) D.cut('low', 4, null, false); this.riders.bounce(d.team, 1.4) }
        break
      case 'cat': A.play('cat'); h.call([L.cat(n(d.team))[0], L.from(by('mid', 1 - d.team))], 'g', 1.9, 2); if (safe && D.focusT === null) D.cut(Math.random() < 0.5 ? 'front' : 'frontR', 3.4, d.team, false); break
      case 'delta': h.delta(d.team, d.v); break
      case 'bananaThrow': A.play('throw'); break
      case 'slip': A.play('slip'); h.call([...L.slip(n(d.team)), L.from(by('banana', 1 - d.team))], 'g', 1.5, 1); this.riders.bounce(d.team, 1.1); this.fx.burst(d.team, roll(d.team), this.race.teams[d.team].v, 16, 1); D.kick(0.35); break
      case 'plungerShot': A.play('throw'); show(1 - d.team, 2.6); break
      case 'plungerHit': A.play('suck'); h.call([...L.plungerHit(n(d.team)), L.from(by('plunger', 1 - d.team))], 'g', 1.6, 2); this.race.teams[d.team].squash = 0.35; break
      case 'plungerPop': A.play('pop'); D.kick(0.5); this.fx.burst(1 - d.team, roll(1 - d.team), this.race.teams[1 - d.team].v, 40, 1.1); this.riders.bounce(1 - d.team, 0.9); break
      case 'crush': A.play('crush'); h.call(L.crush(n(d.victim)), cls(d.team), 1.7, 3); D.kick(1.3); this.fx.burst(d.victim, roll(d.victim), 18, 50, 1.2); this.fx.ring(roll(d.victim), 1); this.riders.bounce(d.victim, 1.5); break
      case 'clash': A.play('crush'); h.call(L.clash, 'g', 1.7, 3); D.kick(1.5); for (const t of [0, 1]) { this.fx.burst(t, roll(t), 18, 36, 1.2); this.riders.bounce(t, 1) } break
      case 'core': A.play('core'); h.call(L.core(n(d.team)), cls(d.team), 2.3, 3); if (safe) D.cut(d.team ? 'front' : 'frontR', 3.6, d.team); this.riders.bounce(d.team, 1); break
      case 'revive': A.play('revive'); h.call(L.revive(n(d.team)), cls(d.team), 1.6, 2); break
      case 'low': A.play('low'); h.call(L.low(n(d.team), Math.round(d.level * 100)), cls(d.team), 1.6, 1); break
      case 'steal': A.play('steal'); h.call(L.steal(n(d.team)), cls(d.team), 1.9, 2); if (safe && D.focusT === null) D.cut('high', 4.5); break
      case 'lead': A.play('lead'); h.call(L.lead(n(d.team)), cls(d.team), 1.5, 1); A.cheer(1.2); break
      case 'land': { const a = this.race.teams[d.team]; A.play('land', d.power); D.kick(d.power * 0.55); this.v2.copy(roll(d.team)); this.v2.y -= a.r; this.fx.ring(this.v2, d.power); this.riders.bounce(d.team, d.power * 0.8); break }
      case 'hop': A.play('hop'); { const q = this.rolls[d.team].root.position; for (let i = 0; i < 5; i++) this.fx.dust(q.x + (Math.random() - 0.5) * 3, roadY(this.race.teams[d.team].s) + 0.4, q.z, (Math.random() - 0.5) * 7, 2, 4, 1.5, 0.8) } break
      case 'bump': if (d.power > 0.35) { A.play('bump', d.power); D.kick(d.power * 0.2) } break
      case 'finish': {
        const w = d.team
        this.race.winGap = d.gap; this.race.winTimeout = d.timeout
        this.streak = this.lastWin === w ? this.streak + 1 : 1; this.lastWin = w; this.score[w]++
        for (const p of this.players.team(w)) p.wins++
        this.slow = 0.32; this.slowT = 1.5; this.flash = 0.3; A.play('win'); D.kick(0.8); D.win = false; D.cut('front', 99, null, false)
        this.fx.burst(w, roll(w), 10, 70, 1.3)
      }
    }
  }

  /** 推进游戏世界；不渲染 */
  tickWorld(dt) {
    const race = this.race
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 1 }
    const wdt = dt * this.slow
    this.time += wdt
    for (this.acc += wdt; this.acc >= 1 / 60; this.acc -= 1 / 60) race.step(1 / 60)
    this.crowd.update(dt, { phase: this.phase, race })
    if (this.phase === 'intro') {
      const left = FLOW.intro - race.t, n = Math.ceil(left)
      if (n !== this.tick && n <= 3 && n > 0) { this.hud.count(n); this.audio.play('tick') }
      this.tick = n
      if (left <= 0) { this.phase = 'race'; race.t = 4; race.start(); race.t = 0 }
    } else if (this.phase === 'race') {
      const lead = Math.max(race.teams[0].s, race.teams[1].s)
      if (!this.said500 && lead > RACE.length - 500) { this.said500 = true; this.hud.call(this.hud.L.last, 'g', 2, 3) }
      if (race.over && this.slowT <= 0) {
        this.phase = 'results'; this.left = FLOW.results; this.dir.win = true; this.dir.cut('front', 99, race.winner)
        const nx = THEMES[(this.themeIndex + 1) % THEMES.length], zh = this.opt.lang === 'zh'
        this.hud.results(race.winner, race, this.players, this.score, this.streak, zh ? `${nx.zh} · ${nx.skinZh}` : `${nx.en}, ${nx.skinEn}`)
      }
    } else {
      this.left -= dt
      this.fx.rate('conf', dt * 7, () => this.fx.confetti(this.rolls[race.winner].root.position, race.winner))
      if (this.left <= 0) this.next()
    }

    for (let i = 0; i < 2; i++) {
      const a = race.teams[i], b = race.teams[1 - i], r = this.rolls[i]
      r.update(a, wdt)
      if (a.stealT > 0 && Math.abs(a.u - b.u) < 3.4) this.ribbons[1 - i].cut((this.cutFrom ||= [0, 0])[i] || a.s - 2, a.s + 0.6)
      ;(this.cutFrom ||= [0, 0])[i] = a.stealT > 0 ? a.s - 1 : 0
      this.ribbons[i].update(a, wdt, this.time, a.wind)
      this.fx.trail(i, a, r.root.position, roadY(a.s), wdt)
    }
    this.smash.update(race, wdt, (kind, t) => { this.audio.play('smash', 0.8); this.dir.kick(0.22); this.riders.bounce(t, 0.25) }, this.dir.cam.position)
    this.riders.update(race, this.rolls, wdt, this.time, this.phase)
    this.cats.update(race, this.rolls, wdt, this.time); this.gadgets.update(race, this.rolls, wdt, this.time)
    this.dir.update(race, wdt, this.phase)
    this.fx.ambient(this.dir.cam.position, race.teams[0].v, wdt)
    this.fx.update(wdt, this.px)
    this.spect.update(this.dir.fs, this.time)
    this.terrain.update(this.dir.fs, 1, this.time)
    this.gates.update(this.dir.fs)
    this.flash = Math.max(0, this.flash - dt * 2.2)
    this.hud.update(dt, this)
    this.audio.update(dt, race, this.phase)
  }
  render(dt) {
    const a = this.race.teams, v = Math.max(a[0].v, a[1].v), D = this.dir, cam = D.cam
    this.sky.update(cam, D.focus, this.time, baseY(D.fs))
    this.r.info.reset()
    this.post.render(dt, this.time, clamp((v - 9) / 14) * (this.phase === 'race' ? 1 : 0.3), this.flash * 0.6)
    this.hud.labels(this.riders, cam, this.W, this.H, Math.min(2, devicePixelRatio), this.phase, this.rolls, dt)
  }
  frameOnce(dt) { this.tickWorld(dt); this.render(dt) }
  layout() {
    const obs = document.body.classList.contains('obs'), vw = innerWidth, narrow = vw < innerHeight * 9 / 16 + 360, drawer = narrow && !obs && document.body.classList.contains('drawer')
    const vh = Math.round(innerHeight * (drawer ? 0.54 : 1)) // 抽屉打开时画面缩到上半屏
    document.body.classList.toggle('narrow', narrow)
    let H = vh, W = H * 9 / 16
    // 手机等窄屏铺满，采集画面保持 9:16
    if (W > vw || (PHONE && narrow && !obs && !drawer)) { W = vw; H = PHONE && !obs && !drawer ? vh : Math.min(vh, vw * 16 / 9) }
    W = Math.round(W); H = Math.round(H); this.W = W; this.H = H
    const s = $('stage'); s.style.width = W + 'px'; s.style.height = H + 'px'; s.style.setProperty('--u', W / 1080 + 'px')
    if (!this.r) return
    const pr = Math.min(devicePixelRatio, 1080 / W) * this.scaleK
    this.r.setPixelRatio(pr); this.r.setSize(W, H, false); this.post.size(W, H, pr); this.px = H * pr
    this.dir.cam.aspect = W / H
  }
  /** 自动画质：连续掉帧就降分辨率 */
  watch(dt) {
    if (+this.opt.quality !== 0) return
    this.fpsT += dt; this.fpsN++
    if (this.fpsT < 3) return
    const fps = this.fpsN / this.fpsT; this.fpsT = this.fpsN = 0
    if (fps < 42 && this.scaleK > 0.45) { this.scaleK *= 0.85; this.layout() }
  }
}

const game = window.__game = new Game()
if (Q.get('obs')) document.body.classList.add('obs')
await document.fonts?.load?.('400 20px Huang', '厕').catch(() => {})
try {
  await game.boot((m) => { $('bootmsg').textContent = m })
  game.frameOnce(0)
  $('boot').classList.add('gone')
  game.ready = true
} catch (e) {
  console.error(e)
  $('bootmsg').textContent = '启动失败：请用开启了硬件加速的 Chrome 或 Edge 打开'
}
addEventListener('resize', () => game.layout())
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range') return
  if (e.key === 'h' || e.key === 'H') { document.body.classList.toggle('obs'); game.layout() }
})
addEventListener('pointerdown', () => game.audio.unlock())
addEventListener('keydown', () => game.audio.unlock())
$('open').addEventListener('click', () => { const on = document.body.classList.toggle('drawer'); $('open').textContent = on ? game.hud.L.shut : game.hud.L.drawer; game.layout() })
let last = performance.now()
function loop(now) {
  requestAnimationFrame(loop)
  const real = Math.max(0, now - last) / 1000, dt = Math.min(0.05, real)
  last = now
  if (!game.ready || game.manual) return
  game.frameOnce(dt)
  if (real < 0.5) game.watch(real)
}
requestAnimationFrame(loop)
