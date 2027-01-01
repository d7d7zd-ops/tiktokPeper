import { clamp, rng } from '../util.js'
import { GIFTS } from '../config.js'

/* 本机模拟的直播间：一群有各自习惯的假观众，只通过公开的事件入口影响游戏。 */
const A = ['mia', 'noodle', 'papa', 'kai', 'luna', 'big', 'tiny', 'sir', 'leo', 'zoe', 'max', 'spicy', 'lazy', 'captain', 'nina', 'otto', 'ruby', 'turbo', 'momo', 'jay', 'ivy', 'hugo', 'coco', 'finn']
const B = ['bear', 'wipes', '_97', 'roll', 'cat', '.exe', 'queen', 'dumpling', 'boss', '_live', 'potato', '404', 'chan', 'waffle', 'duck', '_xo', 'panda', 'tofu', 'racer', 'pickle']
const ZH = ['爱吃薯条', '今天不加班', '楼下小卖部', '阿强本强', '一只咸鱼', '奶茶三分糖', '隔壁老王', '快乐小狗', '熬夜冠军', '糖醋里脊', '橘子汽水', '大力出奇迹', '月亮不睡', '芝士就是力量', '小熊软糖', '风一样的男子', '摸鱼专家', '土豆泥', '麻辣兔头', '不想起床']
const CHAT = {
  zh: ['哈哈哈哈', '这卷纸跑赢我了', '笑死', '别掉纸啊', '太瘦了太瘦了', '主播快喊人', '稳住能赢', '这猫是谁放的', '我的小人呢', '冲啊啊啊', '要没纸了！', '翻盘翻盘'],
  en: ['LMAO', 'why am i watching this', 'we need more paper', 'GO GO GO', 'who sent the cat', 'so thin already', 'im on top lol', 'comeback!!', 'this is peak live', 'save the paper'],
}

export class Crowd {
  constructor(send) {
    this.send = send
    this.r = rng(Date.now() & 0xffff)
    this.viewers = []
    this.size = 46        // 在线人数
    this.heat = 1         // 活跃度倍数
    this.enabled = true
    this.lang = 'zh'
    this.carry = 0
  }
  pick(a) { return a[(this.r() * a.length) | 0] }
  make() {
    const n = this.viewers.length
    const zh = this.r() < (this.lang === 'zh' ? 0.6 : 0.08)
    const name = zh ? this.pick(ZH) + (this.r() < 0.4 ? ((this.r() * 99) | 0) : '') : this.pick(A) + this.pick(B)
    const v = {
      id: 'sim' + n + '_' + ((this.r() * 1e6) | 0), name,
      chatty: 0.3 + this.r() ** 2 * 1.5, liker: this.r() ** 2 * 2, rich: this.r() ** 7,
      side: this.r() < 0.5 ? 0 : 1, joined: false,
    }
    this.viewers.push(v)
    return v
  }
  /** ctx: { phase, race } */
  update(dt, ctx) {
    if (!this.enabled) return
    const want = Math.round(this.size)
    if (this.viewers.length < want && this.r() < dt * 6) this.make()
    while (this.viewers.length > want) this.viewers.splice((this.r() * this.viewers.length) | 0, 1)
    const n = this.viewers.length
    if (!n) return
    this.carry += dt * this.heat * (0.9 + n * 0.055)
    while (this.carry > 1) { this.carry--; this.act(this.pick(this.viewers), ctx) }
  }
  act(v, { phase, race }) {
    const user = { id: v.id, name: v.name }
    const say = (text) => this.send({ type: 'chat', user, text })
    if (!v.joined) { v.joined = true; return say(String(v.side + 1)) }
    if (phase !== 'race' || !race) { if (this.r() < 0.3) say(this.pick(CHAT[this.lang])); return }
    const a = race.teams[v.side], b = race.teams[1 - v.side], gap = b.s - a.s
    // 送礼意愿随局势走：快没纸、落后或将要冲线时更愿意掏钱
    const drama = 1 + (a.paper < 0.2 ? 1.6 : 0) + clamp(gap / 40) * 1.2 + (Math.max(a.s, b.s) > 2100 ? 0.8 : 0)
    const roll = this.r()
    if (roll < 0.05 * drama * (0.35 + v.rich * 2)) {
      // 越贵越少见；有钱的观众更愿意往上送
      const list = Object.keys(GIFTS), w = list.map((k) => GIFTS[k].coins ** -(0.42 - v.rich * 0.3))
      let g = this.r() * w.reduce((a, b) => a + b), at = 0
      while ((g -= w[at]) > 0 && at < list.length - 1) at++
      const tier = list[at]
      const count = tier === 'small' && this.r() < 0.35 ? 2 + ((this.r() * 3) | 0) : 1
      return this.send({ type: 'gift', user, gift: tier, count })
    }
    if (roll < 0.05 + 0.34 * v.liker * 0.5) return this.send({ type: 'like', user, count: 3 + ((this.r() * 12) | 0) })
    if (this.r() > v.chatty) return
    const q = this.r()
    if (gap > 10 && q < 0.35) return say('3')
    if (a.paper < 0.25 && q < 0.6) return say(this.lang === 'zh' ? '稳' : 'save')
    if (q < 0.7) return say(this.lang === 'zh' ? '冲' : 'go')
    say(this.pick(CHAT[this.lang]))
  }
}
