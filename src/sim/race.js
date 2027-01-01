import { clamp, damp, rng, smooth } from '../util.js'
import { GIFTS, RACE, STEAL } from '../config.js'
import { roadY } from '../world/track.js'

/* 比赛的全部规则。不碰画面和 DOM，因此可以在 Node 里成百局地跑来调平衡。 */
export const radiusOf = (paper) =>
  Math.sqrt(RACE.rCore ** 2 + Math.max(0, paper) * (RACE.rFull ** 2 - RACE.rCore ** 2))

const freshTeam = (i) => ({
  i, s: 0, v: 0, u: (i ? 1 : -1) * RACE.lane, du: 0, y: 0, vy: 0, air: false,
  paper: 1, mode: 'roll', spin: 0, r: RACE.rFull, grow: 1,
  hype: 0, pace: 0, wind: 0,
  stealVotes: 0, stealT: 0, stealCd: 6, stolen: 0,
  giantT: 0, crushCd: 0, stun: 0, squash: 0, cats: [], catQueue: 0,
  hop: 0, finished: 0, load: 0, form: 0, catLoad: 0, harm: 0,
  peels: 0, peel: null, slipT: 0, slipLen: 1, yaw: 0, plungers: 0, plunger: null, chiliT: 0, cloudT: 0, soaked: 0, stealGot: 0, lastPaperWarn: 1, members: 0, coreTime: 0,
})

export class Race {
  constructor(seed = 1, emit = () => {}) {
    this.emit = emit
    this.rand = rng(seed * 7919 + 13)
    this.t = 0
    this.running = false
    this.over = false
    this.winner = -1
    this.leader = -1
    this.leadHold = 0
    this.wob = [this.rand() * 9, this.rand() * 9]
    this.teams = [freshTeam(0), freshTeam(1)]
    for (const a of this.teams) a.y = roadY(0) + a.r
  }
  start() { this.running = true; this.emit('start') }

  /* ---- 观众输入。k 按人数缩放，人少时每个人的作用更明显 ---- */
  weight(i) { return 1 / Math.sqrt(3 + this.teams[i].members) }
  cheer(i) { const a = this.teams[i]; a.hype = Math.min(1.3, a.hype + 0.34 * this.weight(i)) }
  vote(i, dir) { const a = this.teams[i]; a.pace = clamp(a.pace + dir * 0.5 * this.weight(i), -1, 1); this.cheer(i) }
  like(i, n = 1) { const a = this.teams[i]; a.wind = Math.min(1.2, a.wind + 0.05 * n * this.weight(i)) }
  voteSteal(i) { const a = this.teams[i]; a.stealVotes += this.weight(i) * 1.4; this.cheer(i) }

  addPaper(i, amount) {
    const a = this.teams[i]
    a.paper = Math.min(RACE.paperCap, a.paper + amount)
    if (a.mode === 'core' && a.paper > 0.012) {
      a.mode = 'roll'
      this.emit('revive', { team: i })
    }
  }
  gift(i, tier, count = 1) {
    if (this.over) return
    const a = this.teams[i], b = this.teams[1 - i], g = GIFTS[tier]
    // 礼物刷得越密，单个补纸越少：大直播间也保得住“会没纸”的悬念
    const soft = 1 / (1 + a.load * 0.22)
    a.load += count
    const plus = (n) => { const was = a.paper; this.addPaper(i, n); this.emit('delta', { team: i, v: a.paper - was }) }
    if (tier === 'small') plus(g.paper * count * soft)
    if (tier === 'banana') b.peels = Math.min(8, b.peels + count)
    if (tier === 'plunger') a.plungers = Math.min(5, a.plungers + count)
    if (tier === 'chili') a.chiliT = Math.min(20, a.chiliT + g.time * count)
    if (tier === 'cloud') { b.cloudT = Math.min(20, b.cloudT + g.time * count / (1 + b.harm * 0.45)); b.harm++ }
    if (tier === 'mid') b.catQueue = Math.min(8, b.catQueue + count)
    if (tier === 'big') {
      plus(g.paper * count * soft)
      a.giantT = Math.min(25, a.giantT + g.time * count)
      a.crushCd = 0
    }
    this.emit('gift', { team: i, tier, count })
  }

  canSteal(i) {
    const a = this.teams[i], b = this.teams[1 - i], gap = b.s - a.s
    return gap > STEAL.minGap && gap < 150 && !a.finished && a.stealT <= 0 && a.stealCd <= 0 && a.giantT <= 0 && b.mode !== 'core'
  }

  /** 扣纸；滚动中的纸卷至少留一点，不会被礼物直接清零 */
  lose(a, n) {
    const real = Math.min(n, Math.max(0, a.paper - 0.015))
    a.paper -= real
    this.emit('delta', { team: a.i, v: -real })
    return real
  }
  gadgets(a, b, dt) {
    const G = GIFTS
    a.harm *= Math.exp(-dt / 25)
    a.chiliT = Math.max(0, a.chiliT - dt); a.cloudT = Math.max(0, a.cloudT - dt)
    // 香蕉皮：一片一片来，刷得越密每次打滑越短
    if (a.slipT > 0) {
      a.slipT -= dt
      const p = clamp(1 - a.slipT / a.slipLen)
      a.yaw = a.slipT > 0 ? (p * p * (3 - 2 * p)) * Math.PI * 4 : 0
    } else if (a.peels > 0 && !a.peel && !a.finished) { a.peels--; a.peel = { t: 0 }; this.emit('bananaThrow', { team: a.i }) }
    if (a.peel && (a.peel.t += dt) >= G.banana.fly) {
      a.peel = null
      a.slipT = a.slipLen = Math.max(0.9, G.banana.slip / (1 + a.harm * 0.2)); a.harm += 0.5
      this.emit('slip', { team: a.i })
    }
    // 皮搋子：飞过去、吸住、拔下来带走一截纸
    if (!a.plunger && a.plungers > 0 && !a.finished) { a.plungers--; a.plunger = { t: 0, hit: false }; this.emit('plungerShot', { team: a.i }) }
    if (a.plunger) {
      const was = a.plunger.t, pop = G.plunger.time - 0.35
      a.plunger.t += dt
      if (!a.plunger.hit && a.plunger.t >= G.plunger.fly) { a.plunger.hit = true; this.emit('plungerHit', { team: b.i }) }
      if (was < pop && a.plunger.t >= pop) {
        const got = this.lose(b, G.plunger.steal / (1 + b.harm * 0.45)); b.harm++
        const gain = Math.max(got, 0.03) // 对面没纸也不让人白送
        this.addPaper(a.i, gain); a.stolen += got
        this.emit('delta', { team: a.i, v: gain }); this.emit('plungerPop', { team: a.i })
      }
      if (a.plunger.t >= G.plunger.time) a.plunger = null
    }
  }

  step(dt) {
    this.t += dt
    const T = this.teams
    for (const a of T) {
      const b = T[1 - a.i], gap = b.s - a.s
      // 情绪和风都会自己散掉，观众得一直参与
      a.hype = Math.max(0, a.hype - dt * (0.1 + a.hype * 0.13))
      a.wind = Math.max(0, a.wind - dt * (0.06 + a.wind * 0.12))
      a.pace = damp(a.pace, 0, 0.07, dt)
      a.load *= Math.exp(-dt / 30)
      a.catLoad *= Math.exp(-dt / 25)
      // 每队状态缓慢起伏，空房间里也不会永远平手
      a.form = clamp(a.form + (this.rand() - 0.5) * 0.05 * Math.sqrt(dt), -0.035, 0.035)
      a.stun = Math.max(0, a.stun - dt)
      a.squash = damp(a.squash, 0, a.stun > 0 ? 0.6 : 5, dt)
      a.crushCd -= dt
      if (a.giantT > 0 && this.running) {
        a.giantT -= dt
        if (a.giantT <= 0) this.emit('giantEnd', { team: a.i })
      }

      let target = 0
      if (this.running) {
        const pushed = 1 + a.form + 0.085 * Math.min(1, a.hype) + 0.11 * a.pace
        const free = 1 + 0.07 * Math.min(1, a.wind) + 0.06 * clamp(gap / 55)
        if (a.mode === 'core') target = RACE.coreSpeed * (1 + 0.28 * Math.min(1, a.hype) + 0.2 * Math.min(1, a.wind))
        else target = RACE.speed * pushed * free
        if (a.giantT > 0) target *= gap > 2 ? 1.4 : 1.1
        if (a.stealT > 0) target *= 1.03
        if (a.cats.length) target *= Math.pow(GIFTS.mid.slow, Math.min(2, a.cats.length))
        if (a.stun > 0) target *= 0.55
        if (a.slipT > 0) target *= GIFTS.banana.slow
        if (a.cloudT > 0) target *= GIFTS.cloud.slow
        if (a.chiliT > 0) target *= GIFTS.chili.boost * (a.mode === 'core' ? 1.25 : 1)
        if (a.plunger?.hit) target *= 1.12
        if (b.plunger?.hit) target *= 0.82
        if (a.finished) target *= Math.max(0, 1 - (this.t - a.finished) * 0.62)
      }
      a.v = damp(a.v, target, this.t < 4 ? 1.1 : 2.2, dt)
      a.s += a.v * dt

      // 掉纸：滚得越快，每米掉得越多
      if (a.mode === 'roll' && this.running && !a.finished) {
        const rel = a.v / RACE.speed
        let use = RACE.burn * a.v * dt * Math.pow(Math.max(rel, 0.4), RACE.burnPow) * (1 + Math.max(0, a.paper - 0.55) * RACE.burnThick)
        if (a.giantT > 0) use *= 0.35
        if (a.chiliT > 0) use *= GIFTS.chili.burn
        if (a.stealT > 0) use = 0
        for (const c of a.cats) if (c.t > 0.7 && c.t < GIFTS.mid.catTime - 0.5) { const n = (GIFTS.mid.shred / (GIFTS.mid.catTime - 1.2)) * dt * c.k; use += n; c.ate = (c.ate || 0) + n }
        if (a.cloudT > 0) { use += GIFTS.cloud.soak * dt; a.soaked += GIFTS.cloud.soak * dt } // 泡烂的纸成片往下掉，每 2 秒报一次数
        if (a.soaked > 0 && (a.cloudT <= 0 || a.soaked > GIFTS.cloud.soak * 2)) { this.emit('delta', { team: a.i, v: -a.soaked }); a.soaked = 0 }
        a.paper -= use
        for (const w of [0.3, 0.12]) if (a.paper < w && a.lastPaperWarn >= w) this.emit('low', { team: a.i, level: w })
        a.lastPaperWarn = a.paper
        if (a.paper <= 0) {
          a.paper = 0
          a.mode = 'core'
          this.emit('core', { team: a.i })
        }
      }
      if (a.mode === 'core') a.coreTime += dt

      // 猫
      if (this.running && a.catQueue > 0 && a.cats.length < 2 && !a.finished) {
        a.catQueue--
        a.cats.push({ t: 0, k: 1 / (1 + a.catLoad * 0.3), side: this.rand() < 0.5 ? -1 : 1, id: this.rand() })
        a.catLoad++
        this.emit('cat', { team: a.i })
      }
      for (const c of a.cats) { c.t += dt; if (c.t >= GIFTS.mid.catTime && c.ate) this.emit('delta', { team: a.i, v: -c.ate }) }
      a.cats = a.cats.filter((c) => c.t < GIFTS.mid.catTime)

      if (this.running) this.gadgets(a, b, dt)

      // 抢纸：落后的一方压到对面的纸带上，把它卷回来
      a.stealCd -= dt
      a.stealVotes = Math.max(0, a.stealVotes - dt * 0.12)
      if (this.running && !this.over && this.canSteal(a.i) &&
        (a.stealVotes >= 1 || ((gap > STEAL.autoGap || a.mode === 'core') && this.rand() < dt * 0.14))) {
        a.stealT = STEAL.time
        a.stealVotes = 0
        this.emit('steal', { team: a.i })
      }
      if (a.stealT > 0) {
        a.stealT -= dt
        if (Math.abs(a.u - b.u) < 3.2 || a.mode === 'core') {
          const got = STEAL.gain * dt
          this.addPaper(a.i, got)
          a.stolen += got
          a.stealGot += got
        }
        if (a.stealT <= 0 || gap < 7) { a.stealT = 0; a.stealCd = STEAL.cooldown; this.emit('delta', { team: a.i, v: a.stealGot }); a.stealGot = 0 }
      }

      // 巨无霸碾压
      if (a.giantT > 0 && this.running && a.crushCd <= 0 && Math.abs(gap) < 8 && !b.finished) {
        a.crushCd = 3.2
        if (b.giantT > 0) { b.crushCd = 3.2; this.emit('clash', {}) }
        else {
          b.stun = 1.8; b.squash = 1
          this.lose(b, 0.07)
          this.emit('crush', { team: a.i, victim: b.i })
        }
      }
      const rTarget = radiusOf(a.paper)
      a.grow = damp(a.grow, a.giantT > 0 ? GIFTS.big.scale : 1, a.giantT > 0 ? 3.2 : 2, dt)
      a.r = damp(a.r, rTarget * a.grow, 7, dt)
    }

    this.lateral(dt)
    this.vertical(dt)
    for (const a of T) if (a.mode === 'roll') a.spin += (a.v / a.r) * dt

    if (!this.running) return
    // 领先易手
    const d = T[0].s - T[1].s, lead = d > 1.5 ? 0 : d < -1.5 ? 1 : -1
    if (lead >= 0 && lead !== this.leader && !this.over) {
      if (this.leader >= 0 && this.t - this.leadHold > 5) { this.emit('lead', { team: lead }); this.leadHold = this.t }
      this.leader = lead
    }
    for (const a of T) if (!a.finished && a.s >= RACE.length) {
      a.finished = this.t
      if (!this.over) { this.over = true; this.winner = a.i; this.emit('finish', { team: a.i, gap: a.s - T[1 - a.i].s }) }
    }
    if (!this.over && this.t > RACE.maxTime) {
      this.over = true; this.winner = d >= 0 ? 0 : 1
      this.emit('finish', { team: this.winner, gap: Math.abs(d), timeout: true })
    }
  }

  lateral(dt) {
    const T = this.teams
    for (const a of T) {
      const b = T[1 - a.i], home = (a.i ? 1 : -1) * RACE.lane
      let want = home + 0.7 * Math.sin(this.t * 0.55 + this.wob[a.i]) + 0.35 * Math.sin(this.t * 1.3 + this.wob[a.i] * 2)
      if (a.stealT > 0) want = b.u
      else if (a.giantT > 0) want = home * (Math.abs(a.s - b.s) < 30 ? 0.35 : 0.7)
      else if (b.giantT > 0 && Math.abs(a.s - b.s) < 16) want = home * 1.55
      a.du = damp(a.du, clamp((want - a.u) * 1.5, -6, 6), 4, dt)
      a.u += a.du * dt
    }
    const [a, b] = T
    // 只有前后真正重叠时才互相顶
    const reach = (a.r + b.r) * 0.85, near = 1 - smooth(reach * 0.7, reach, Math.abs(a.s - b.s))
    if (near > 0) {
      const wa = a.mode === 'core' ? 1.4 : (RACE.width / 2) * (a.grow * 0.5 + 0.5)
      const wb = b.mode === 'core' ? 1.4 : (RACE.width / 2) * (b.grow * 0.5 + 0.5)
      const over = (wa + wb + 0.25 - (b.u - a.u)) * near
      if (over > 0) {
        const share = wb / (wa + wb), hit = a.du - b.du
        a.u -= over * share; b.u += over * (1 - share)
        if (hit > 0.7) {
          a.du = -hit * 0.5; b.du = hit * 0.5
          this.emit('bump', { power: clamp(hit / 4) })
        }
      }
    }
    for (const t of T) t.u = clamp(t.u, -9.5, 9.5)
  }

  vertical(dt) {
    for (const a of this.teams) {
      const g = roadY(a.s)
      if (a.mode === 'core') {
        // 竖起来一蹦一蹦；y 为纸筒中心
        const rate = this.running && a.v > 1 ? 1.75 : 0
        const before = a.hop
        a.hop += dt * rate
        if (Math.floor(before) !== Math.floor(a.hop)) this.emit('hop', { team: a.i })
        const p = a.hop % 1
        a.y = damp(a.y, g + RACE.width / 2 + Math.sin(Math.PI * clamp((p - 0.12) / 0.8)) * 3.1 * (rate ? 1 : 0), 24, dt)
        a.vy = 0
        continue
      }
      const floor = g + a.r
      const vG = (roadY(a.s + 0.4) - g) / 0.4 * a.v // 贴地时随坡面的竖直速度
      a.vy -= 21 * dt
      a.y += a.vy * dt
      if (a.y <= floor + 0.02) {
        const hit = vG - a.vy
        if (a.air && hit > 5) { this.emit('land', { team: a.i, power: clamp(hit / 14) }); a.vy = vG + hit * 0.22 } else a.vy = Math.max(a.vy, vG)
        a.y = floor
        a.air = false
      } else a.air = a.y > floor + 0.3
    }
  }
}
