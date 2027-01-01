/* 一局一个世界：赛道、纸卷、光线、植被、路上能撞的东西。玩法不变，画面每局都新。 */
export const THEMES = [
  {
    id: 'alpine', zh: '阿尔卑斯滑坡', en: 'Alpine Slide', skin: 'paper', skinZh: '巨型厕纸', skinEn: 'Toilet Paper',
    road: 'dirt', side: 'grass', roadTint: '#ffe9cf', sideTint: '#fffbe0', grass: '#86a83f', grassTip: '#c0cf6a', grassDensity: 1,
    sun: { az: 0.75, el: 0.72, color: '#fff1d8', power: 4.2 }, zenith: '#1e62bd', horizon: '#c5dcec', cloud: 0.52, fog: 0.0021, env: 1.05,
    plants: [['pine', 11], ['rock', 3], ['flower', 60]], props: ['hay', 'toilet', 'cone', 'fence', 'melon'], dust: '#b99a74',
    mount: { rock: '#68706f', low: '#4d6340', snow: 0.5, mesa: 0 },
  },
  {
    id: 'sakura', zh: '樱吹雪山道', en: 'Sakura Pass', skin: 'sushi', skinZh: '巨型寿司卷', skinEn: 'Sushi Roll',
    road: 'gravel', side: 'grass', roadTint: '#fff3ea', sideTint: '#f3ffd9', grass: '#7c9a3c', grassTip: '#d8dd8a', grassDensity: 0.9,
    sun: { az: 0.95, el: 0.5, color: '#ffe0c4', power: 4.1 }, zenith: '#5b8fd0', horizon: '#f6dcd8', cloud: 0.45, fog: 0.0026, env: 0.85,
    plants: [['sakura', 9], ['rock', 2], ['lantern', 0.7]], props: ['barrel', 'crate', 'melon', 'fence', 'cone'], dust: '#d9c5b4', petals: '#ffc4d4',
    mount: { rock: '#7d8296', low: '#7d8a6a', snow: 0.55, mesa: 0 },
  },
  {
    id: 'desert', zh: '赤焰峡谷', en: 'Red Canyon', skin: 'carpet', skinZh: '波斯地毯卷', skinEn: 'Persian Carpet',
    road: 'redrock', side: 'sand', roadTint: '#ffffff', sideTint: '#ffe9d2', grass: '#a89a55', grassTip: '#e0cf90', grassDensity: 0.16,
    sun: { az: 0.6, el: 0.58, color: '#ffe3b8', power: 4.8 }, zenith: '#2a6fc0', horizon: '#f0d2ac', cloud: 0.3, fog: 0.0022, env: 0.7,
    plants: [['cactus', 5], ['rock', 7]], props: ['barrel', 'pot', 'crate', 'cone', 'toilet'], dust: '#d99a66',
    mount: { rock: '#b5623c', low: '#c98a58', snow: 9, mesa: 1 },
  },
  {
    id: 'snow', zh: '暴雪滑道', en: 'Blizzard Run', skin: 'tape', skinZh: '巨型胶带卷', skinEn: 'Packing Tape',
    road: 'packed', side: 'snow', roadTint: '#e2ecfa', sideTint: '#ffffff', grass: '#8d8f78', grassTip: '#e8eef5', grassDensity: 0.08,
    sun: { az: 0.85, el: 0.4, color: '#ffdcb0', power: 3.9 }, zenith: '#2f6cb8', horizon: '#dfe3ee', cloud: 0.5, fog: 0.0028, env: 0.8,
    plants: [['snowpine', 12], ['rock', 2]], props: ['snowman', 'fence', 'crate', 'cone', 'toilet'], dust: '#f4f8ff', petals: '#ffffff',
    mount: { rock: '#5f6b80', low: '#c9d6e6', snow: 0.12, mesa: 0 },
  },
]
