/* 礼物与状态图标，手绘 SVG，不依赖系统表情字体。 */
const s = (b) => `<svg viewBox="0 0 48 48" aria-hidden="true">${b}</svg>`
export const ICON = {
  like: s('<path d="M24 42S5 30 5 17.500C5 10.5 10 6 15.5 6 19.5 6 22.5 8 24 11c1.5-3 4.5-5 8.5-5C38 6 43 10.5 43 17.5 43 30 24 42 24 42z" fill="#ff3d6e"/><path d="M12 15c0-3 2-5 4.5-5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  small: s('<path d="M24 24v20" stroke="#2f8f3f" stroke-width="3.5"/><path d="M24 37c6 0 10-3 11-8-6-1-10 2-11 8zM24 41c-6 0-9-3-10-7 5-1 9 1 10 7z" fill="#3fae52"/><path d="M11 12c0 11 5 17 13 17s13-6 13-17c-4 0-6 2-7 4-1-5-3-8-6-11-3 3-5 6-6 11-1-2-3-4-7-4z" fill="#f02440"/><path d="M18 16c0 6 2 9 6 13 4-4 6-7 6-13-3 1-5 3-6 5-1-2-3-4-6-5z" fill="#b3112a"/>'),
  mid: s('<path d="M8 20 7 4l11 7h12L41 4l-1 16c2 3 3 6 3 9 0 9-8 15-19 15S5 38 5 29c0-3 1-6 3-9z" fill="#f08a24"/><path d="M19 11l2 8M24 10v9M29 11l-2 8" stroke="#a8480c" stroke-width="2.5" stroke-linecap="round"/><path d="M14 33c0-5 5-6 10-6s10 1 10 6-5 8-10 8-10-3-10-8z" fill="#fff3df"/><ellipse cx="15" cy="24.5" rx="4" ry="4.8" fill="#d6ee4a"/><ellipse cx="33" cy="24.5" rx="4" ry="4.8" fill="#d6ee4a"/><ellipse cx="15.5" cy="24.5" rx="1.6" ry="4" fill="#111"/><ellipse cx="32.5" cy="24.5" rx="1.6" ry="4" fill="#111"/><path d="M21.5 30h5L24 33z" fill="#e0566b"/><path d="M24 33c-1 3-4 3-5 2M24 33c1 3 4 3 5 2" stroke="#7a3a1a" stroke-width="1.8" fill="none"/>'),
  big: s('<circle cx="24" cy="24" r="21" fill="#ffc52e"/><circle cx="24" cy="24" r="16" fill="none" stroke="#e29a00" stroke-width="2"/><circle cx="24" cy="24" r="11" fill="none" stroke="#e29a00" stroke-width="2"/><circle cx="24" cy="24" r="7" fill="#8a5a2b"/><circle cx="24" cy="24" r="4.5" fill="#2a1a0c"/><path d="M36 41c5 2 9 1 11-1v6H30z" fill="#ffc52e"/>'),
  banana: s('<path d="M21 4h7l1 10c8 6 14 14 15 25l-5 3c-3-8-7-13-12-16-1 7-2 12-4 18h-5c0-7 1-12 2-18-5 3-9 7-12 12l-5-4c3-10 9-17 17-21z" fill="#ffd321"/><path d="M24 14c-1 8-2 15-4 29M28 15c6 6 10 14 12 25M21 15C14 20 9 26 7 36" stroke="#c98f00" stroke-width="2" fill="none"/><path d="M20 3h9v5h-8z" fill="#7a5312"/>'),
  plunger: s('<path d="M31 3l6 5-15 20-7-5z" fill="#c08a4c"/><path d="M8 20c8-3 19 5 20 14l-4 9c-9 0-20-8-22-16z" fill="#d52b1f"/><path d="M2 27c6 1 20 10 22 16" stroke="#8c140c" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  chili: s('<path d="M13 12c9-5 19 0 19 10 0 9 5 15 13 20-15 4-30-5-33-20-1-4-1-8 1-10z" fill="#ec2012"/><path d="M17 17c-1 8 3 15 10 19" stroke="#ff9a86" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 15c1-6 7-8 13-5l-3 5zM13 10 8 3" fill="#3f9a35" stroke="#3f9a35" stroke-width="3" stroke-linecap="round"/>'),
  cloud: s('<path d="M12 28a9 9 0 0 1 0-18 13 13 0 0 1 24-2 10 10 0 0 1 1 20z" fill="#aab6c9"/><path d="M26 22l-8 12h6l-3 11 11-15h-7l5-8z" fill="#ffc52e"/><path d="M12 33l-3 8M38 33l-3 8" stroke="#55a6ff" stroke-width="3.5" stroke-linecap="round"/>'),
  seat: s('<path fill-rule="evenodd" d="M24 3c12 0 18 9 18 20S35 45 24 45 6 34 6 23 12 3 24 3zm0 8c-7 0-10 5-10 13s4 13 10 13 10-5 10-13-3-13-10-13z" fill="#fff"/><path d="M17 1h14v6H17z" fill="#ffc52e"/>'),
  crown: s('<path d="M5 38 3 13l12 9L24 6l9 16 12-9-2 25z" fill="#ffc52e"/>'),
}
/** 纸卷剖面：半径就是剩余纸量 */
export const rollIcon = (t, paper, core) => {
  const r = Math.sqrt(36 + Math.max(0, paper) * 405), c = t ? ['#1467e6', '#7fb4ff'] : ['#e8192c', '#ff9aa2']
  let rings = ''
  if (!core) for (let q = r - 2.4; q > 7.5; q -= 2.9) rings += `<circle cx="24" cy="24" r="${q.toFixed(1)}" fill="none" stroke="${c[1]}" stroke-width=".8"/>`
  return s((core ? '' : `<circle cx="24" cy="24" r="${Math.min(23, r).toFixed(1)}" fill="${c[0]}" stroke="#fff" stroke-width="1.6"/>`) + rings + '<circle cx="24" cy="24" r="6.5" fill="#b98a58"/><circle cx="24" cy="24" r="4.4" fill="#2a1a0c"/>')
}
