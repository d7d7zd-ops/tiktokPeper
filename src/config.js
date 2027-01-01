/** 所有影响手感和平衡的数字都在这里。长度单位米，时间单位秒。 */
export const RACE = {
  length: 2800,
  lane: 4.7,              // 两条赛道中心到中线的距离
  width: 7.4,             // 纸卷宽
  rFull: 4.6,             // 满纸半径
  rCore: 1.25,            // 纸筒半径
  speed: 18.2,            // 基础滚速
  coreSpeed: 9.2,         // 只剩纸筒时蹦跳的速度
  burn: 0.0004,          // 基础速度下每米掉的纸（占满卷比例）
  burnPow: 2.2,           // 滚得越快，每米掉纸越多
  burnThick: 1.1,         // 纸卷越厚外层越松，掉得越快
  paperCap: 1.25,
  maxTime: 200,
}
export const GIFTS = {
  small: { paper: 0.07, points: 10, coins: 1 },
  mid: { catTime: 5.5, shred: 0.13, slow: 0.8, points: 60, coins: 30 },
  big: { time: 10, paper: 0.22, scale: 1.65, points: 400, coins: 500 },
}
export const STEAL = { time: 7, gain: 0.015, cooldown: 14, minGap: 9, autoGap: 20 }
export const FLOW = { intro: 9, results: 13, maxRiders: 26 }

export const TEAM = [
  { id: 'red', hex: '#e8192c', paper: '#f2424f', soft: '#ff5a5f', deep: '#9c0717' },
  { id: 'blue', hex: '#1467e6', paper: '#3a86f2', soft: '#4b9dff', deep: '#073a96' },
]
