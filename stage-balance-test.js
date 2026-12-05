// 普通怪、精英与 Boss 的分关数值回归
const src = ['enemy-config.js', 'battle-config.js', 'main.js']
  .map(f => require('fs').readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, {
  get(t, k) { if (k === 'measureText') return () => ({ width: 10 }); return () => {}; },
  set() { return true; }
});
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 })
};
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, spawnEnemy, spawnBoss, enemyStageBalance,
  get player() { return player; }, get enemies() { return enemies; },
  get gameTime() { return gameTime; }, set gameTime(v) { gameTime = v; },
  set state(v) { state = v; }
};`);
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.message); }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function near(actual, expected, msg) { assert(Math.abs(actual - expected) < 1e-8, msg + '：' + actual + ' ≠ ' + expected); }
function fresh(level = 1, seconds = 0) {
  G.resetGame(); G.state = 'play'; G.player.level = level; G.gameTime = seconds;
  G.player.hp = G.player.maxhp = 9999;
}
function normal(level, seconds = 0, type = 'stick') {
  fresh(level, seconds); G.spawnEnemy(type, 0, 0); return G.enemies[G.enemies.length - 1];
}
function boss(stage) {
  fresh(Math.max(1, (stage - 1) * 10 + 1)); G.spawnBoss(stage); return G.enemies[G.enemies.length - 1];
}

test('七段配置完整覆盖二十一关，未配置关回退原强度', () => {
  for (let stage = 1; stage <= 21; stage++) {
    const band = G.enemyStageBalance(stage);
    assert(band.hp > 0 && band.dmg > 0 && band.bossHp > 0 && band.bossDmg > 0, '第 ' + stage + ' 关缺少数值');
  }
  const fallback = G.enemyStageBalance(26);
  assert(fallback.hp === 1 && fallback.dmg === 1 && fallback.bossHp === 1 && fallback.bossDmg === 1, '越界关不是原强度');
});

test('首关裸装普通怪保留生命减压，数量减半后生命提高 30%', () => {
  const e = normal();
  near(e.hp, 60.84, '首关火柴人生命'); assert(e.dmg === 7, '首关火柴人攻击=' + e.dmg);
  near(e.hp, 50 * 1.2 * 1.3 * 0.78, '首关生命没有按原成长公式提高 30%');
});

test('首关第十波仍按波数成长，但保持裸装减压', () => {
  const early = normal(10, 120);
  near(early.hp, 50 * 1.2 * 1.3 * 0.78 * 1.76 * 1.27, '首关末波生命');
  assert(early.dmg === Math.round(14 * 0.7 * 0.75 * 1.3), '首关末波攻击=' + early.dmg);
  assert(early.hp < 50 * 1.2 * 1.3 * 1.76 * 1.27, '首关末波没有实际降低生命');
});

test('精英同样使用首关减压、30% 生命补偿与全局攻击倍率', () => {
  const e = normal(1, 0, 'elitePencil');
  near(e.hp, 460 * 1.2 * 1.3 * 0.78, '首关精英生命'); assert(e.dmg === 16, '首关精英攻击=' + e.dmg);
});

test('第二关小幅回升，第三至五关分关倍率不变', () => {
  const second = normal(11);
  near(second.hp, 50 * 1.2 * 1.3 * 0.90 * 1.24 * 1.30, '第二关生命'); assert(second.dmg === 9, '第二关攻击=' + second.dmg);
  for (const stage of [3, 4, 5]) {
    const band = G.enemyStageBalance(stage);
    assert(band.hp === 1 && band.dmg === 1 && band.bossHp === 1 && band.bossDmg === 1, '第 ' + stage + ' 关分关倍率变化');
  }
});

test('第一关 Boss 不加血，后续 Boss 提高 30%，攻击仍统一降低 30%', () => {
  const first = boss(1);
  near(first.hp, 4200 * 1.1 * 1.875 * 0.90, '首个 Boss 生命'); assert(first.dmg === 17, '首个 Boss 攻击=' + first.dmg);
  const second = boss(2);
  near(second.hp, 6400 * 1.1 * 1.875 * 0.95 * 1.3, '第二 Boss 生命'); assert(second.dmg === 20, '第二 Boss 攻击=' + second.dmg);
});

test('后期分段继续增强，第 20 关保持原倍率，第 21 关使用新倍率', () => {
  const mid = G.enemyStageBalance(10), late = G.enemyStageBalance(15), final = G.enemyStageBalance(20);
  assert(mid.hp === 1.05 && mid.dmg === 1.05 && mid.bossHp === 1 && mid.bossDmg === 1, '第六至十关倍率错误');
  assert(late.hp === 1.10 && late.dmg === 1.10 && late.bossHp === 1.05 && late.bossDmg === 1.10, '第十一至十五关倍率错误');
  assert(final.hp === 1.15 && final.dmg === 1.15 && final.bossHp === 1.10 && final.bossDmg === 1.15, '第 20 关倍率错误');
  const last = boss(20);
  near(last.hp, 213500 * 1.1 * 1.875 * 1.10 * 1.3, '第 20 关 Boss 生命'); assert(last.dmg === 153, '第 20 关 Boss 攻击=' + last.dmg);
  const ray = boss(21), band = G.enemyStageBalance(21);
  assert(band.hp === 1.20 && band.dmg === 1.20 && band.bossHp === 1.15 && band.bossDmg === 1.20, '第 21 关分关倍率错误');
  near(ray.hp, 235000 * 1.1 * 1.875 * 1.15 * 1.3, '透明胶鳐生命'); assert(ray.dmg === 165, '透明胶鳐攻击=' + ray.dmg);
});

console.log(failed ? 'STAGE_BALANCE_TEST_FAILURES: ' + failed : 'STAGE_BALANCE_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
