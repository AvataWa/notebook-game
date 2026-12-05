// 同屏怪物上限：近战与远程独立受限，每 3 关提升一档，Boss 额外保留位置
const src = ['battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js']
  .map(f => require('fs').readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
function makeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') return text => ({ width: String(text).length * 10 });
      if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return () => {};
    },
    set() { return true; }
  });
}
function makeCanvas() {
  const context = makeCtx();
  return {
    width: 0, height: 0, style: {}, getContext: () => context,
    addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 })
  };
}
const mainCanvas = makeCanvas();
global.window = {
  addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: false })
};
global.document = { getElementById: () => mainCanvas, createElement: () => makeCanvas() };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, spawnEnemy, summonMob, spawnBoss, spawnHorde, spawnInkShade, updateBoss, normalEnemyCount, normalEnemyCap,
  canSpawnEnemyType,
  get BATTLE() { return BATTLE; },
  get enemies() { return enemies; }, get player() { return player; }, set state(v) { state = v; },
  set gameTime(v) { gameTime = v; }
};`);
let failed = 0;
function test(name, fn) { try { fn(); console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.message); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh(level = 1) { G.resetGame(); G.state = 'play'; G.player.level = level; }
function fill(type, count) {
  for (let i = 0; i < count; i++) G.spawnEnemy(type, 200 + i, 200);
}

test('每 3 关提升一档，远程始终为近战的 40%', () => {
  const cases = [
    [1, 10, 4], [21, 10, 4], [31, 15, 6],
    [91, 25, 10], [181, 40, 16], [201, 40, 16]
  ];
  for (const [level, melee, ranged] of cases) {
    fresh(level);
    assert(G.normalEnemyCap('melee') === melee, `等级 ${level} 近战上限错误：${G.normalEnemyCap('melee')}`);
    assert(G.normalEnemyCap('ranged') === ranged, `等级 ${level} 远程上限错误：${G.normalEnemyCap('ranged')}`);
    assert(G.normalEnemyCap() === melee + ranged, `等级 ${level} 总上限错误`);
  }
});

test('近战、远程与精英分别严格停在各自上限', () => {
  fresh(); fill('stick', 30); fill('elitePencil', 10);
  fill('pencilthrower', 10); fill('forkpen', 10); fill('eliteCrossbow', 10);
  assert(G.normalEnemyCount('melee') === 10, '近战不是 10：' + G.normalEnemyCount('melee'));
  assert(G.normalEnemyCount('ranged') === 4, '远程不是 4：' + G.normalEnemyCount('ranged'));
  assert(G.normalEnemyCount() === 14 && G.enemies.length === 14, '总数不是 10 近战 + 4 远程');
  assert(!G.canSpawnEnemyType('stick') && !G.canSpawnEnemyType('eliteCrossbow'), '满员类别仍可生成');
});

test('远程满员不会阻塞随机近战刷怪', () => {
  fresh(); fill('pencilthrower', 20);
  assert(G.normalEnemyCount('ranged') === 4, '远程预备数量错误');
  for (let i = 0; i < 30; i++) G.spawnEnemy();
  assert(G.normalEnemyCount('melee') === 10, '远程满员后近战没有补到 10');
  assert(G.normalEnemyCount('ranged') === 4, '随机刷怪突破了远程上限');
});

test('逐个召唤补到对应上限，Boss 登场清空并独立保留', () => {
  fresh(); fill('pencilthrower', 4); fill('stick', 9);
  assert(G.summonMob('spider', 100, 100) !== null, '第 10 只近战召唤物未生成');
  assert(G.summonMob('spider', 110, 110) === null, '第 11 只近战未被拦截');
  G.spawnBoss(1);
  assert(G.normalEnemyCount() === 0, 'Boss 登场没有清空普通怪');
  assert(G.enemies.length === 1 && G.enemies.filter(e => e.boss).length === 1, 'Boss 没有独立保留');
});

test('近战满员时墨债生成失败且不改造已有怪物', () => {
  fresh(); fill('stick', 10);
  const before = G.enemies.map(e => ({ id: e.id, name: e.name, shade: e.shade }));
  assert(G.spawnInkShade('candle') === false, '近战满员时墨债仍报告生成成功');
  assert(G.enemies.length === 10, '满员墨债增加了怪物数量');
  assert(G.enemies.every((e, i) => e.id === before[i].id && e.name === before[i].name && e.shade === before[i].shade), '已有怪物被误改成墨债');
});

test('Boss 召唤后两类仍可分别补满，最终为 14 普通怪 + 1 Boss', () => {
  fresh(); G.spawnBoss(1);
  const boss = G.enemies[G.enemies.length - 1];
  assert(boss.arch === 'charger', '测试 Boss 不是召唤冲锋原型');
  boss.summonT = 0; G.updateBoss(boss, 0.01);
  assert(G.normalEnemyCount('melee') === 4, 'Boss 第一批近战召唤数不正确：' + G.normalEnemyCount('melee'));
  while (G.normalEnemyCount('melee') < G.normalEnemyCap('melee')) G.summonMob('stick', 100, 100);
  while (G.normalEnemyCount('ranged') < G.normalEnemyCap('ranged')) G.summonMob('pencilthrower', 110, 110);
  assert(G.summonMob('stick', 120, 120) === null, '近战超过上限时未被拦截');
  assert(G.summonMob('pencilthrower', 130, 130) === null, '远程超过上限时未被拦截');
  assert(G.normalEnemyCount() === 14, '连续召唤后普通怪数量不是 14：' + G.normalEnemyCount());
  assert(G.enemies.length === 15 && G.enemies.filter(e => e.boss).length === 1, '总数不是 14 普通怪 + 1 Boss');
});

test('编队数量与自然刷怪速度均减半', () => {
  fresh(201); G.gameTime = 0; G.spawnHorde();
  assert(G.normalEnemyCount() === 5, '开局编队不是原来的 10 减半到 5');
  fresh(201); G.gameTime = 60; G.spawnHorde();
  assert(G.normalEnemyCount() === 8, '中期编队不是原来的 16 减半到 8：' + G.normalEnemyCount());
  assert(G.BATTLE.spawning.spawnRateMul === 0.5 && G.BATTLE.spawning.hordeSizeMul === 0.5, '数量减半配置不完整');
});

console.log(failed ? 'ENEMY_CAP_TEST_FAILURES: ' + failed : 'ENEMY_CAP_TEST_OK (7/7)');
process.exitCode = failed ? 1 : 0;
