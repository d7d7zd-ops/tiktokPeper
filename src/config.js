/** 所有影响手感和平衡的数字都在这里。长度单位米，时间单位秒。 */
export const RACE = {
  length: 2800,
  lane: 4.7,              // 两条赛道中心到中线的距离
  width: 7.4,             // 纸卷宽
  rFull: 4.6,             // 满纸半径
  rCore: 1.25,            // 纸筒半径
  speed: 18.2,            // 基础滚速
  coreSpeed: 9.2,         // 只剩纸筒时蹦跳的速度
  burn: 0.00038,          // 基础速度下每米掉的纸（占满卷比例）
  burnPow: 2.2,           // 滚得越快，每米掉纸越多
  burnThick: 1.1,         // 纸卷越厚外层越松，掉得越快
  paperCap: 1.25,
  maxTime: 200,
}
/* 七种礼物，按价位从低到高。coins 是建议绑定的平台礼物价位；有的帮自己，有的坑对面，低中高价都各有选择。 */
export const GIFTS = {
  small: { paper: 0.07, points: 10, coins: 1 },                                        // 玫瑰：补一圈纸
  banana: { fly: 0.75, slip: 1.5, slow: 0.45, points: 20, coins: 5 },                  // 香蕉皮：对面原地打转
  mid: { catTime: 5.5, shred: 0.13, slow: 0.8, points: 60, coins: 30 },
  plunger: { fly: 0.5, time: 2.1, steal: 0.08, points: 120, coins: 99 },               // 皮搋子：吸住对面，拽一把纸回来
  chili: { time: 6, boost: 1.24, burn: 0.45, points: 200, coins: 199 },                // 辣椒火箭：喷火加速，还省纸
  cloud: { time: 8, slow: 0.88, soak: 0.024,  points: 300, coins: 299 },                   // 乌云暴雨：对面的纸泡烂，猛掉
  big: { time: 10, paper: 0.22, scale: 1.65, points: 600, coins: 1000 },
}
export const STEAL = { time: 7, gain: 0.015, cooldown: 14, minGap: 9, autoGap: 20 }
export const FLOW = { intro: 9, results: 13, maxRiders: 26 }

export const TEAM = [
  { id: 'red', hex: '#e8192c', paper: '#f2424f', soft: '#ff5a5f', deep: '#9c0717' },
  { id: 'blue', hex: '#1467e6', paper: '#3a86f2', soft: '#4b9dff', deep: '#073a96' },
]
