import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, radiusOf } from '../src/sim/race.js'
import { Crowd } from '../src/sim/crowd.js'
import { RACE } from '../src/config.js'
import { setTrackSeed } from '../src/world/track.js'

export function play(seed, size, heat = 1) {
  setTrackSeed(seed)
  const log = {}
  const race = new Race(seed, (e) => { log[e] = (log[e] || 0) + 1 })
  const team = new Map()
  const crowd = new Crowd((ev) => {
    if (ev.type === 'chat' && (ev.text === '1' || ev.text === '2')) { team.set(ev.user.id, +ev.text - 1); race.teams[+ev.text - 1].members++; return }
    const t = team.get(ev.user.id)
    if (t === undefined) return
    if (ev.type === 'like') race.like(t, ev.count)
    else if (ev.type === 'gift') race.gift(t, ev.gift, ev.count)
    else if (ev.text === '3') race.voteSteal(t)
    else if (ev.text === '冲') race.vote(t, 1)
    else if (ev.text === '稳') race.vote(t, -1)
    else race.cheer(t)
  })
  crowd.size = size; crowd.heat = heat
  for (let i = 0; i < 9 * 30; i++) { race.step(1 / 30); crowd.update(1 / 30, { phase: 'intro', race }) }
  race.t = 0; race.start()
  while (!race.over && race.t < 400) { race.step(1 / 30); crowd.update(1 / 30, { phase: 'race', race }) }
  return { time: race.t, winner: race.winner, log, gap: Math.abs(race.teams[0].s - race.teams[1].s), paper: race.teams.map((t) => t.paper), race }
}

test('纸量和半径单调对应', () => {
  assert.equal(radiusOf(0), RACE.rCore)
  assert.ok(Math.abs(radiusOf(1) - RACE.rFull) < 1e-9)
})

for (const size of [0, 8, 46, 200]) test(`${size} 名观众：时长 2～3 分钟，两队机会均等`, () => {
  const N = 60, res = Array.from({ length: N }, (_, i) => play(i + 1, size))
  const avg = (f) => res.reduce((s, r) => s + f(r), 0) / N
  const sum = (k) => avg((r) => r.log[k] || 0).toFixed(2)
  console.log(`size=${size} time=${avg((r) => r.time).toFixed(0)} [${Math.min(...res.map((r) => r.time)).toFixed(0)}-${Math.max(...res.map((r) => r.time)).toFixed(0)}] red=${avg((r) => +(r.winner === 0)).toFixed(2)} gap=${avg((r) => r.gap).toFixed(0)} lead=${sum('lead')} core=${sum('core')} revive=${sum('revive')} steal=${sum('steal')} cat=${sum('cat')} gift=${sum('gift')} crush=${sum('crush')} paper=${avg((r) => r.paper[0]).toFixed(2)} max=${Math.max(...res.flatMap((r) => r.paper)).toFixed(2)}`)
  for (const r of res) assert.ok(r.time > 110 && r.time <= 201, `时长 ${r.time}`)
  const red = avg((r) => +(r.winner === 0))
  assert.ok(red > 0.3 && red < 0.7, `红队胜率 ${red}`)
})
test('滚得快掉纸更多', () => {
  const run = (dir) => { const r = new Race(3); r.start(); for (let i = 0; i < 1800; i++) { r.step(1 / 30); if (i % 10 === 0) r.vote(0, dir) } return r.teams[0] }
  const fast = run(1), slow = run(-1)
  assert.ok(fast.s > slow.s && fast.paper < slow.paper)
})
test('没纸变纸筒，补纸复活', () => {
  const r = new Race(3); r.start(); r.teams[0].paper = 0.001
  for (let i = 0; i < 3000 && r.teams[0].mode === 'roll'; i++) r.step(1 / 30)
  assert.equal(r.teams[0].mode, 'core')
  r.gift(0, 'small'); assert.equal(r.teams[0].mode, 'roll')
})

test('七种礼物各自有效，并且都会回报数字或事件', async () => {
  const { GIFTS } = await import('../src/config.js')
  assert.equal(Object.keys(GIFTS).length, 7)
  const run = (tier, sec = 9) => {
    const ev = [], r = new Race(5, (e) => ev.push(e))
    r.start(); r.teams.forEach((a) => { a.paper = 0.6 })
    for (let i = 0; i < 150; i++) r.step(1 / 30)
    if (tier) r.gift(0, tier)
    for (let i = 0; i < sec * 30; i++) r.step(1 / 30)
    return { a: r.teams[0], b: r.teams[1], ev }
  }
  const base = run(null)
  for (const t of ['small', 'plunger', 'big']) assert.ok(run(t).a.paper > base.a.paper + 0.02, t + ' 应给本队加纸')
  for (const t of ['mid', 'plunger', 'cloud']) assert.ok(run(t).b.paper < base.b.paper - 0.02, t + ' 应让对面掉纸')
  for (const t of ['banana', 'mid']) assert.ok(run(t).b.s < base.b.s - 5, t + ' 应让对面减速')
  const c = run('chili'); assert.ok(c.a.s > base.a.s + 10 && c.a.paper > base.a.paper, '辣椒又快又省')
  for (const [t, e] of [['small', 'delta'], ['banana', 'slip'], ['mid', 'delta'], ['plunger', 'plungerPop'], ['big', 'delta']]) assert.ok(run(t).ev.includes(e), t)
  const s = run('banana', 15); assert.equal(s.b.yaw, 0) // 转完要回正
})
