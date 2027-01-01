/* 观众名册：跨局保留队伍和连胜，按局清零贡献。 */
export class Players {
  constructor() { this.map = new Map() }
  get(user) {
    let p = this.map.get(user.id)
    if (!p) {
      let h = 0
      for (const c of user.id + user.name) h = (h * 31 + c.charCodeAt(0)) >>> 0
      p = { id: user.id, name: user.name, team: -1, score: 0, total: 0, hue: h % 360, seed: h, last: 0, joinedAt: 0, round: -1, wins: 0 }
      this.map.set(user.id, p)
    }
    return p
  }
  count(team) { let n = 0; for (const p of this.map.values()) if (p.team === team) n++; return n }
  weaker() { return this.count(0) <= this.count(1) ? 0 : 1 }
  top(team, n = 3) {
    return [...this.map.values()].filter((p) => (team < 0 ? p.team >= 0 : p.team === team) && p.score > 0)
      .sort((a, b) => b.score - a.score).slice(0, n)
  }
  team(i) { return [...this.map.values()].filter((p) => p.team === i) }
  newRound(round) {
    for (const [id, p] of this.map) {
      p.score = 0
      if (round - p.round > 3) this.map.delete(id) // 三局没动静就离场
    }
  }
}
