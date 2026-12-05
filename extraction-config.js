/* 搜打撤：16 页地图、固定据点与撤离规则。页面内坐标沿用单页战斗坐标。 */
(function (root, factory) {
  const config = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = config;
  root.EXTRACTION_CONFIG = config;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const pages = [];
  const names = ['装订线', '横线走廊', '错题角落', '铅笔划痕', '格线中庭', '橡皮通道', '演算废墟', '红笔哨站', '作文迷宫', '涂鸦操场', '墨渍回廊', '加密考场', '英语长廊', '五线谱阶', '巡堂考场', '撕页尽头'];
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const index = row * 4 + col;
    pages.push({ id: String.fromCharCode(65 + row) + (col + 1), row, col, index,
      name: names[index], paper: index % 10 + 1, threat: Math.min(6, 1 + Math.floor(index / 3)) });
  }
  const container = (id, page, x, y, tier = 'normal', group = id) => ({ id, page, x, y, tier, group });
  const containers = [
    container('a1-cache', 'A1', 210, -280, 'normal', 'a1-guard'),
    container('a2-cache', 'A2', -220, 260, 'normal', 'a2-guard'),
    container('a3-cache', 'A3', 180, -120, 'normal', 'a3-guard'),
    container('a4-cache', 'A4', -160, -260, 'normal', 'a4-guard'),
    container('b1-cache', 'B1', -230, 210, 'normal', 'b1-guard'),
    container('b2-event', 'B2', 40, -80, 'event', 'b2-guard'),
    container('b3-cache', 'B3', 230, 260, 'normal', 'b3-guard'),
    container('b4-elite', 'B4', -60, -180, 'elite', 'b4-elite'),
    container('c1-cache', 'C1', 190, 170, 'normal', 'c1-guard'),
    container('c2-elite', 'C2', -180, -190, 'elite', 'c2-elite'),
    container('c3-vault', 'C3', 230, 260, 'vault', 'c3-vault-guard'),
    container('c4-cache', 'C4', -210, 230, 'normal', 'c4-guard'),
    container('d1-cache', 'D1', 160, -230, 'normal', 'd1-guard'),
    container('d2-cache', 'D2', -180, 140, 'normal', 'd2-guard')
  ];
  const containerRarity = {
    'a1-cache': 0, 'a2-cache': 0, 'a3-cache': 1, 'a4-cache': 0,
    'b1-cache': 0, 'b2-event': 2, 'b3-cache': 1, 'b4-elite': 2,
    'c1-cache': 1, 'c2-elite': 2, 'c3-vault': 3, 'c4-cache': 1,
    'd1-cache': 2, 'd2-cache': 2
  };
  for (const c of containers) c.rarity = containerRarity[c.id] || 0;
  const group = (id, page, units, x = 0, y = 0) => ({ id, page, units, x, y });
  const guards = [
    group('a1-guard', 'A1', ['stick', 'stick', 'pencilthrower'], 210, -220),
    group('a2-guard', 'A2', ['doodle', 'doodle', 'stick', 'pencilthrower'], -180, 200),
    group('a3-guard', 'A3', ['stick', 'spider', 'spider'], 160, -80),
    group('a4-guard', 'A4', ['crumple', 'stick', 'pencilthrower'], -120, -200),
    group('b1-guard', 'B1', ['doodle', 'doodle', 'sprayer'], -190, 180),
    group('b2-guard', 'B2', ['scissors', 'stick', 'pencilthrower'], 40, -20),
    group('b3-guard', 'B3', ['rage', 'spider', 'forkpen'], 190, 210),
    group('b4-elite', 'B4', ['elitePencil', 'stick', 'pencilthrower', 'pencilthrower'], -60, -110),
    group('c1-guard', 'C1', ['crumple', 'sprayer', 'stick'], 150, 140),
    group('c2-elite', 'C2', ['eliteCrossbow', 'rage', 'pencilthrower'], -140, -130),
    group('c3-vault-guard', 'C3', ['eliteEraser', 'ink', 'forkpen'], 190, 200),
    group('c4-guard', 'C4', ['scissors', 'scissors', 'forkpen'], -180, 180),
    group('d1-guard', 'D1', ['ink', 'sprayer', 'pencilthrower'], 140, -170),
    group('d2-guard', 'D2', ['rage', 'leech', 'forkpen'], -140, 110),
    group('d4-guard', 'D4', ['eliteEye', 'scissors', 'pencilthrower'], 0, -170),
    group('patrol-a', 'A2', ['stick', 'doodle'], 40, -320),
    group('patrol-b', 'B3', ['spider', 'spider'], -260, -250),
    group('patrol-c', 'C4', ['crumple', 'stick'], 180, -280)
  ];
  return Object.freeze({
    version: 1, storageKey: 'notebook-extraction-v1', cols: 4, rows: 4,
    pageWidth: 950, pageHeight: 1342, pageGap: 64, worldWidth: 3992, worldHeight: 5560,
    bagSize: 8, secureSize: 2, consumableSize: 2, searchSeconds: 1.2, extractSeconds: 3,
    patrolAt: 75, patrolRepeat: 180, maxPatrols: 2,
    alertAt: 14 * 60, collectAt: 20 * 60, deadline: 25 * 60,
    pages, containers, guards,
    exits: [
      { id: 'binding-exit', page: 'A1', x: -330, y: 480, name: '装订线撤离', condition: 'always', seconds: 3 },
      { id: 'tear-exit', page: 'D4', x: 310, y: -500, name: '撕页撤离', condition: 'always', seconds: 4 },
      { id: 'boss-exit', page: 'C3', x: -300, y: 460, name: '满分通道', condition: 'boss', seconds: 2 }
    ],
    spawn: { page: 'A1', x: -220, y: 390 },
    boss: { page: 'C3', stage: 3 },
    freeGear: [
      { key: 'cap4', rarity: 0, roll: 50, free: true },
      { key: 'shoes', rarity: 0, roll: 50, free: true }
    ]
  });
});
