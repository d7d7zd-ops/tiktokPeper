import { clamp } from '../util.js'
import { GIFTS, RACE, TEAM } from '../config.js'
import { ICON, rollIcon } from './icons.js'
import { S } from './i18n.js'

const el = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d }
// 昵称来自观众，一律当纯文本
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const glyph = (n) => esc([...n.replace(/^[_.\W]+/u, '') || n][0]?.toUpperCase() || '?')
const avatar = (p) => `<span class="av" style="background:linear-gradient(135deg,hsl(${p.hue} 75% 58%),hsl(${(p.hue + 50) % 360} 70% 36%))">${glyph(p.name)}</span>`

export class Hud {
  constructor(root, labels) {
    this.root = root; this.cv = labels; this.g = labels.getContext('2d'); this.queue = []; this.callT = 0; this.tipT = 0; this.tipI = 0; this.last = {}; this.pops = []
    this.setLang('zh')
  }
  setLang(l) {
    this.lang = l; this.L = S[l]; const L = this.L
    const keep = this.root.className
    this.root.innerHTML = `<div class="top">
      <div class="slabs"><div class="slab"><div class="num disp">1</div><div><b>${L.join(1)}</b><span data-k="n0"></span></div></div>
      <div class="mid"><i class="disp" data-k="score">0 : 0</i><small data-k="name"></small></div>
      <div class="slab b"><div class="num disp">2</div><div><b>${L.join(2)}</b><span data-k="n1"></span></div></div></div>
      <div class="papers">${[0, 1].map((t) => `<div class="paper ${t ? 'b' : ''}" data-k="pp${t}"><div class="strip"><i data-k="ps${t}"></i></div><div class="ri" data-k="ri${t}"></div><em data-k="pt${t}"></em></div>`).join('')}</div>
      <div class="prog"><div class="line"></div><div class="seat">${ICON.seat}</div><div class="mk" data-k="m0"><span>1</span></div><div class="mk b" data-k="m1"><span>2</span></div></div>
      <div class="legend">${['like', ...Object.keys(GIFTS)].map((k) => `<div>${ICON[k]}<span>${L[k]}</span></div>`).join('')}</div></div>
      <div class="tops" data-k="t0"></div><div class="tops b" data-k="t1"></div>
      <div class="call disp" data-k="call"></div><div class="count disp" data-k="count"></div>
      <div class="feed"><div data-k="gifts" style="display:grid;gap:calc(var(--u)*8);justify-items:start"></div><div class="chat" data-k="chat"></div></div>
      <div class="tip" data-k="tip"></div><div class="res" data-k="res"></div>`
    this.root.className = keep
    this.k = Object.fromEntries([...this.root.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e]))
    this.last = {}; this.tipT = 0
  }
  team(t) { return this.L[TEAM[t].id] }
  put(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.k[k].innerHTML = v } }
  css(k, p, v) { const id = k + p; if (this.last[id] !== v) { this.last[id] = v; this.k[k].style[p] = v } }
  /** prio 高的插队；同类低优先级直接丢，避免播报排长龙 */
  call([a, b], cls = '', d = 1.9, prio = 1) {
    if (this.callT > 0.25 && prio < this.callP) return
    this.callT = d; this.callP = prio
    const e = this.k.call
    e.className = 'call disp ' + cls; e.innerHTML = `<span><b style="font-weight:400">${a}</b>${b ? `<small>${b}</small>` : ''}</span>`; e.style.setProperty('--d', d + 's')
    void e.offsetWidth; e.classList.add('on')
  }
  count(v) { const e = this.k.count; e.className = 'count disp'; e.textContent = v; void e.offsetWidth; e.classList.add('on') }
  chat(p, text, t) {
    const d = el(t >= 0 ? 'k' + t : ''); const b = document.createElement('b'); b.textContent = p.name; d.append(b, text)
    this.k.chat.append(d); while (this.k.chat.children.length > 4) this.k.chat.firstChild.remove()
  }
  gift(p, tier, count) {
    const key = p.id + tier, old = this.k.gifts.querySelector(`[data-g="${CSS.escape(key)}"]`)
    if (old) { old.n += count; old.t = 3.4; old.querySelector('i').textContent = '×' + old.n; return }
    const d = el('gift' + (p.team ? ' b' : ''), `${avatar(p)}<span><span class="nm" style="display:inline-block;vertical-align:bottom;max-width:calc(var(--u)*230)">${esc(p.name)}</span> ${this.L.gift[tier]}</span><div class="ic">${ICON[tier]}</div><i class="disp">×${count}</i>`)
    d.dataset.g = key; d.n = count; d.t = 3.4
    this.k.gifts.append(d); while (this.k.gifts.children.length > 2) this.k.gifts.firstChild.remove()
  }
  results(win, race, players, score, streak, next) {
    const L = this.L, top = players.top(-1, 4), gap = Math.max(1, Math.round(Math.abs(race.winGap)))
    this.k.res.innerHTML = `<div class="who ${win ? 'b' : ''}"><span class="disp">${L.win(this.team(win))}</span><br><p>${race.winTimeout ? L.timeout(gap) : L.by(gap)}${streak > 1 ? ` · ${L.streak(streak)}` : ''}</p></div>
      <div class="mvp"><h3 class="disp">${L.mvp}</h3>${top.map((p, i) => `<div class="row"><i class="disp">${i + 1}</i>${avatar(p)}<span class="nm">${esc(p.name)}</span><span class="chip ${p.team ? 'b' : ''}">${this.team(p.team)}</span><em>${Math.round(p.score)}</em></div>`).join('') || L.nobody}
      <div class="next"><span>${L.next}　${next}</span><span data-cd></span></div></div>`
    this.cd = this.k.res.querySelector('[data-cd]')
    this.k.res.classList.add('on'); this.root.classList.add('results')
  }
  /** 纸卷上方跳出的涨跌数字 */
  delta(team, v) {
    const n = Math.round(v * 100)
    if (!n) return
    const e = this.pops.find((p) => p.team === team && p.t < 0.35 && Math.sign(p.n) === Math.sign(n))
    if (e) e.n += n; else { // 同队的数字还没飘走就往上错一行
      const used = this.pops.filter((p) => p.team === team && p.t < 1.2).map((p) => p.row)
      let row = 0; while (used.includes(row)) row++
      this.pops.push({ team, n, t: 0, row })
    }
  }
  drawPops(rolls, cam, w, h, u, dt) {
    const g = this.g, v = this.v
    this.pops = this.pops.filter((p) => (p.t += dt) < 1.7)
    for (const p of this.pops) {
      v.copy(rolls[p.team].root.position).project(cam)
      if (v.z > 1) continue
      const t = p.t, k = u * (t < 0.14 ? 0.5 + t * 5.4 : 1.25 - Math.min(0.25, (t - 0.14) * 2)), x = clamp((v.x * 0.5 + 0.5) * w, 150 * u, w - 150 * u), y = clamp((-v.y * 0.5 + 0.5) * h, h * 0.4, h * 0.57) - t * 70 * u - p.row * 118 * u
      g.globalAlpha = clamp((1.7 - t) * 2.5); g.font = `900 ${Math.round(112 * k)}px NotoX,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
      g.lineWidth = 18 * k; g.strokeStyle = '#16181d'; const s = (p.n > 0 ? '+' : '-') + Math.abs(p.n) + '%'
      g.strokeText(s, x, y); g.fillStyle = p.n > 0 ? '#7dff6a' : '#ffc52e'; g.fillText(s, x, y); g.globalAlpha = 1
    }
  }
  clear() {
    this.pops = []; this.k.res.classList.remove('on'); this.root.classList.remove('results'); this.k.gifts.innerHTML = ''; this.callT = 0; this.k.call.className = 'call disp' }
  update(dt, { race, players, score, theme, phase, left }) {
    const L = this.L
    this.callT -= dt
    this.put('score', `${score[0]} : ${score[1]}`)
    for (let t = 0; t < 2; t++) {
      const a = race.teams[t], p = clamp(a.paper), pc = Math.ceil(a.paper * 100 - 0.01), core = a.mode === 'core'
      this.put('n' + t, L.riders(a.members))
      this.css('ps' + t, 'transform', `scaleX(${(p * 0.66).toFixed(3)})`)
      this.css('ri' + t, 'left', `${(p * 66 + 2).toFixed(1)}%`)
      this.put('ri' + t, rollIcon(t, Math.round(a.paper * 40) / 40, core))
      this.put('pt' + t, core ? '0%' : pc + '%')
      const low = a.paper < 0.15 && phase === 'race'
      if (this.last['low' + t] !== low) { this.last['low' + t] = low; this.k['pp' + t].classList.toggle('low', low) }
      this.css('m' + t, 'left', `${(clamp(a.s / RACE.length) * 100).toFixed(1)}%`)
    }
    const lead = Math.max(race.teams[0].s, race.teams[1].s)
    this.put('name', phase === 'race' ? L.rest(Math.max(0, Math.ceil((RACE.length - lead) / 10) * 10)) : this.lang === 'zh' ? theme.zh : theme.en)
    this.topT = (this.topT || 0) - dt
    if (this.topT < 0) { this.topT = 0.6; for (let t = 0; t < 2; t++) this.put('t' + t, players.top(t, 3).map((p) => `<div>${avatar(p)}<span class="nm">${esc(p.name)}</span><span>${Math.round(p.score)}</span></div>`).join('')) }
    for (const g of [...this.k.gifts.children]) if ((g.t -= dt) < 0) g.remove()
    if ((this.tipT -= dt) < 0) { this.tipT = 5; this.put('tip', L.tips[this.tipI++ % L.tips.length]) }
    if (phase === 'results' && this.cd) this.cd.textContent = Math.max(0, Math.ceil(left)) + 's'
  }
  /** 头顶名牌：自己、各队头号功臣、刚加入和刚出手的人 */
  labels(riders, cam, W, H, pr, phase, rolls, dt) {
    const c = this.cv, g = this.g, w = Math.round(W * pr), h = Math.round(H * pr)
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    g.clearRect(0, 0, w, h)
    if (phase === 'results') return
    const u = w / 1080, v = this.v ||= cam.position.clone(), list = []
    for (let t = 0; t < 2; t++) {
      const S = riders.slots[t].filter(Boolean), best = S.reduce((m, s) => (s.p.score > (m?.p.score || 2) ? s : m), null)
      for (const s of S) { const pr = s.p.id === 'me' ? 9 : s.hero > 0 ? 8 : s === best ? 6 : s.flash > 0 ? 5 : s.age < 3.5 ? 3 : 0; if (pr) list.push([pr, s, t, s === best]) }
    }
    this.drawPops(rolls, cam, w, h, u, dt)
    list.sort((a, b) => b[0] - a[0])
    const used = []
    for (const [, s, t, best] of list.slice(0, 14)) {
      v.copy(s.pos).project(cam)
      if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue
      const d = s.pos.distanceTo(cam.position), k = clamp(30 / d, 0.62, 1.25) * u, x = (v.x * 0.5 + 0.5) * w
      let y = (-v.y * 0.5 + 0.5) * h - 10 * k
      const name = s.p.id === 'me' ? this.L.you : [...s.p.name].slice(0, 9).join('')
      g.font = `900 ${Math.round(25 * k)}px NotoX,sans-serif`
      const tw = g.measureText(name).width, bw = tw + 52 * k, bh = 36 * k
      if (used.some(([a, b, q]) => Math.abs(a - x) < (bw + q) / 2 && Math.abs(b - y) < bh * 1.05)) { y -= bh * 1.1; if (used.some(([a, b, q]) => Math.abs(a - x) < (bw + q) / 2 && Math.abs(b - y) < bh)) continue }
      if (y < h * 0.265) continue
      used.push([x, y, bw])
      g.fillStyle = s.p.id === 'me' ? '#16181d' : TEAM[t].hex; g.beginPath(); g.roundRect(x - bw / 2, y - bh, bw, bh, bh / 2); g.fill()
      g.beginPath(); g.moveTo(x - 7 * k, y - 1); g.lineTo(x + 7 * k, y - 1); g.lineTo(x, y + 9 * k); g.fill()
      g.fillStyle = `hsl(${s.p.hue} 72% 55%)`; g.beginPath(); g.arc(x - bw / 2 + bh / 2, y - bh / 2, bh * 0.42, 0, 7); g.fill()
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(name, x - bw / 2 + 41 * k, y - bh * 0.46)
      g.textAlign = 'center'; g.font = `900 ${Math.round(18 * k)}px NotoX,sans-serif`; g.fillText([...s.p.name.replace(/^[_.]+/, '')][0]?.toUpperCase() || '?', x - bw / 2 + bh / 2, y - bh * 0.46)
      if (best) { g.fillStyle = '#ffc52e'; const cx = x - bw / 2 + bh / 2, cy = y - bh * 1.02, q = 13 * k; g.beginPath(); g.moveTo(cx - q, cy + q * 0.5); g.lineTo(cx - q * 1.1, cy - q * 0.7); g.lineTo(cx - q * 0.45, cy - q * 0.1); g.lineTo(cx, cy - q); g.lineTo(cx + q * 0.45, cy - q * 0.1); g.lineTo(cx + q * 1.1, cy - q * 0.7); g.lineTo(cx + q, cy + q * 0.5); g.fill() }
    }
  }
}
