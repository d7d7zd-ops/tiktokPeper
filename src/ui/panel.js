import { ICON } from './icons.js'
import { GIFTS } from '../config.js'
import { THEMES } from '../world/themes.js'

/** 主播控制台：替观众发弹幕、点赞、送礼，以及开播设置 */
export function buildPanel(root, game) {
  const draw = () => {
    const L = game.hud.L, o = game.opt, zh = o.lang === 'zh'
    const col = (t) => `<div class="${t ? 'bl' : 'r'}">${[['join', L.addV], ['go', L.rush], ['save', L.save], ['steal', L.grab], ['like', ICON.like + L.likes], ...Object.keys(GIFTS).map((k) => [k, ICON[k] + L[k]])].map(([k, v]) => `<button type="button" data-a="${k}" data-t="${t}">${v}</button>`).join('')}</div>`
    const chk = (k, v) => `<label for="o-${k}">${v}<input type="checkbox" id="o-${k}" data-o="${k}" ${o[k] ? 'checked' : ''}></label>`
    root.innerHTML = `<h2>${L.panel}</h2><p class="sub">${L.sub}</p>
      <h3>${L.say}</h3><form><input type="text" id="say" maxlength="40" autocomplete="off" aria-label="${L.say}" placeholder="${L.ph}"><button>${L.send}</button></form>
      <h3>${L.actions}</h3><div class="cols">${col(0)}${col(1)}</div>
      <h3>${L.room}</h3>${chk('auto', L.auto)}
      <label for="o-size">${L.size}<input type="range" id="o-size" data-o="size" min="0" max="200" value="${o.size}"><output>${o.size}</output></label>
      <label for="o-heat">${L.heat}<input type="range" id="o-heat" data-o="heat" min="0.2" max="3" step="0.1" value="${o.heat}"><output>${o.heat}</output></label>${chk('chat', L.show)}
      <h3>${L.settings}</h3>${chk('music', L.music)}${chk('sfx', L.sfx)}${chk('en', L.lang)}
      <label for="o-quality">${L.qual}<select id="o-quality" data-o="quality">${L.q.map((n, i) => `<option value="${i}" ${+o.quality === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label for="track">${L.track}<select id="track">${THEMES.map((t, i) => `<option value="${i}" ${i === game.themeIndex ? 'selected' : ''}>${zh ? t.zh + ' · ' + t.skinZh : t.en + ' · ' + t.skinEn}</option>`).join('')}</select></label>
      <button type="button" data-a="restart">${L.restart}</button>`
  }
  draw()
  root.addEventListener('submit', (e) => {
    e.preventDefault()
    const i = root.querySelector('#say')
    if (i.value.trim()) game.input({ type: 'chat', user: { id: 'me', name: game.hud.L.you }, text: i.value })
    i.value = ''
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]')
    if (!b) return
    if (b.dataset.a === 'restart') return game.next(+root.querySelector('#track').value)
    game.act(b.dataset.a, +b.dataset.t)
  })
  root.addEventListener('input', (e) => {
    const i = e.target, k = i.dataset.o
    if (!k) return
    const v = i.type === 'checkbox' ? i.checked : +i.value
    if (i.type === 'range') i.nextElementSibling.textContent = v
    game.set(k, v)
    if (k === 'en') { draw(); document.getElementById('o-en').focus() }
  })
  return { draw, track: (i) => { const s = root.querySelector('#track'); if (s && document.activeElement !== s) s.value = i } }
}
