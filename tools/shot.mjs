// 无显卡环境下的验收截图：node tools/shot.mjs <输出前缀> '<查询串>' '<步骤JSON>'
// 步骤：{"to":秒} 快进  {"js":"代码"} 执行  {"shot":"名字"} 截图
import { createRequire } from 'node:module'
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright')
const [, , out, query = '', steps = '[{"shot":"a"}]', size = '540x960'] = process.argv
const [w, h] = size.split('x').map(Number)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: w, height: h } })
const errs = []
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|software WebGL/i.test(m.text())) errs.push(m.text().slice(0, 900)) })
p.on('pageerror', (e) => errs.push(String(e.stack || e)))
await p.goto(new URL('../dist/index.html', import.meta.url).href + '?' + query, { waitUntil: 'load' })
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 90000 }).catch(() => errs.push('启动超时'))
await p.evaluate(() => { __game.manual = true })
for (const s of JSON.parse(steps)) {
  if (s.to) await p.evaluate((t) => { const g = __game; for (let i = 0; i < t * 30; i++) g.tickWorld(1 / 30); g.fx.update(0, g.px) }, s.to)
  if (s.js) console.log(s.js.slice(0, 50), '→', JSON.stringify(await p.evaluate(s.js)))
  if (s.shot) { await p.evaluate(() => { __game.terrain.update(__game.dir.fs, 99, __game.time); __game.render(1 / 60) }); await p.screenshot({ path: `${out}-${s.shot}.png`, timeout: 60000 }) }
}
console.log(JSON.stringify(await p.evaluate(() => { const i = __game.r.info.render; return { calls: i.calls, tris: i.triangles, phase: __game.phase, teams: __game.race.teams.map((t) => [t.s | 0, +t.paper.toFixed(2), t.mode]) } })))
if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 6).join('\n---\n'))
await b.close()
