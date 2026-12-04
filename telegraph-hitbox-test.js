// 红色预警与受击判定回归：圈外无隐形伤害、消失帧不命中、扫掠未显示区域不提前结算。
require('./creature-designs.js');
require('./creature-design-renderer.js');
require('./creature-game-runtime.js');
const fs = require('fs');
const src = ['battle-config.js', 'enemy-config.js', 'main.js', 'boss-ai-runtime.js', 'boss-standard-runtime.js']
  .map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, { get(t, k) { if (k === 'measureText') return () => ({ width: 10 }); return () => {}; }, set() { return true; } });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, spawnEnemy, spawnBoss, updateMeleeSwing, enemySwingRange,
  get player() { return player; }, get enemies() { return enemies; },
  set state(v) { state = v; }
};`);
const S = globalThis.BossStandardRuntime, AI = globalThis.BossAI;
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh() {
  G.resetGame(); G.state = 'play';
  G.player.x = 0; G.player.y = 0; G.player.hp = G.player.maxhp = 999;
  G.player.hurtT = 0; G.player.goldT = 0; G.player.xpNext = 999999;
}
function meleeAt(x) {
  const e = (G.spawnEnemy('stick', x, 0), G.enemies[G.enemies.length - 1]);
  e.swingT = 0.13; e.swingHit = false; e.swingDamage = false; e.swingUnparryable = false; e.swingCd = 999;
  return e;
}
function freshRay() {
  fresh(); G.spawnBoss(21);
  const e = G.enemies[G.enemies.length - 1];
  e.x = 0; e.y = 0; e.faceA = 0; e.kbx = e.kby = 0;
  return e;
}
function activeAt(e, progress) {
  e.huntT = Math.max(0.001, e.activeDuration * (1 - progress));
  S.update(e, 0.001);
}

test('普通红圈外 11.9 像素安全，圈内正常命中', () => {
  fresh();
  let e = meleeAt(0);
  const range = G.enemySwingRange(e);
  e.x = range + 11.9;
  const hp = G.player.hp;
  G.updateMeleeSwing(e, 0.01);
  assert(G.player.hp === hp && !e.swingDamage, '角色中心在红圈外仍被隐形半径命中');

  fresh(); e = meleeAt(range - 1);
  G.updateMeleeSwing(e, 0.01);
  assert(G.player.hp < hp && e.swingDamage, '角色中心在红圈内却没有正常受击');
});

test('普通挥击计时归零的消失帧不再扣血', () => {
  fresh(); const e = meleeAt(30); e.swingT = 0.005;
  const hp = G.player.hp;
  G.updateMeleeSwing(e, 0.01);
  assert(e.swingT === 0 && G.player.hp === hp && !e.swingDamage, '红圈已经消失的最后一帧仍结算伤害');
});

test('胶鳐翼缘只伤害已扫到区域，扫掠后段正常命中', () => {
  const e = freshRay(), angle = 0.75;
  G.player.x = Math.cos(angle) * 150; G.player.y = Math.sin(angle) * 150;
  S.startAttack(e, 'raySweep');
  e.huntMode = 'active'; e.huntT = e.activeDuration;
  const hp = G.player.hp;
  activeAt(e, 0);
  assert(G.player.hp === hp && !e.actionHit, '第一帧尚未画到的扇形区域提前扣血');
  activeAt(e, 0.99);
  assert(G.player.hp < hp && e.actionHit, '扫掠已经覆盖角色后仍未命中');
});

test('扫掠辅助函数严格区分未扫到、已扫到与距离边界', () => {
  const e = { x: 0, y: 0 };
  const target = { x: Math.cos(0.75) * 100, y: Math.sin(0.75) * 100 };
  assert(!AI.sweptConeContains(e, 0, 150, 2, 0.12, target), '未扫到的一侧被判定在扇形内');
  assert(AI.sweptConeContains(e, 0, 150, 2, 1.8, target), '已扫到的一侧没有被判定在扇形内');
  assert(!AI.sweptConeContains(e, 0, 99, 2, 2, target), '扇形距离外仍被命中');
});

if (failed) { console.error('TELEGRAPH_HITBOX_TEST_FAILED (' + failed + ')'); process.exit(1); }
console.log('TELEGRAPH_HITBOX_TEST_OK (' + passed + '/' + passed + ')');
