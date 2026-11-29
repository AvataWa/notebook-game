// 墨迹对抗回归：夺地失衡、断线不易主、击杀不转化
const src = require('fs').readFileSync(__dirname + '/enemy-config.js', 'utf8') + '\n' + require('fs').readFileSync(__dirname + '/main.js', 'utf8').replace("'use strict';", '');
const fakeCtx = new Proxy({}, { get(t, k) { if (k === 'measureText') return () => ({ width: 10 }); return () => {}; }, set() { return true; } });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas }; global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, addInkStain, addHostileInk, addInkStroke, addLinkedTrail, inkCellAt, update,
  spawnEnemy, spawnBoss, killEnemy, render,
  get enemies() { return enemies; },
  set time(v) { gameTime = v; }, set state(v) { state = v; }
};`);
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.message); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function near(a, b) { return Math.abs(a - b) < 1e-8; }
function fresh() { G.resetGame(); G.state = 'play'; G.time = 0; }
function cutLine(e) {
  G.addLinkedTrail(e, 160, 0, '#70645e', true, 12, 1.5, 12, 'trailX', 'trailY', 'trailS');
  G.addInkStroke(80, -20, 80, 20, '#1a2b8f', false);
}

test('夺地会打断普通怪，独立冷却内不会重复触发', () => {
  fresh(); G.spawnEnemy('stick', 0, 0); const e = G.enemies[0];
  G.addHostileInk(0, 0, 8, 30, e.id); G.addInkStain(0, 0, 5, 30, '#1a2b8f');
  assert(near(e.stunT, 0.4) && near(e.groundStealCd, 1.2), '普通怪夺地时长或冷却错误');
  e.stunT = 0; G.addHostileInk(0, 0, 8, 30, e.id); G.addInkStain(0, 0, 5, 30, '#1a2b8f');
  assert(!e.stunT, '冷却内再次夺地仍触发');
  G.time = 1.3; G.addHostileInk(0, 0, 8, 30, e.id); G.addInkStain(0, 0, 5, 30, '#1a2b8f');
  assert(near(e.stunT, 0.4), '冷却结束后无法再次夺地');
});
test('Boss 仅短暂延迟，且使用更长独立冷却', () => {
  fresh(); G.spawnBoss(1); const e = G.enemies.find(x => x.boss); e.x = e.y = 0;
  G.addHostileInk(0, 0, 8, 45, e.id); G.addInkStain(0, 0, 5, 45, '#1a2b8f');
  assert(near(e.stunT, 0.12) && near(e.groundStealCd, 2), 'Boss 夺地时长或冷却错误');
});
test('重复涂已有彩墨不会误判为夺地', () => {
  fresh(); G.spawnEnemy('stick', 0, 0); const e = G.enemies[0];
  G.addInkStain(0, 0, 5, 30, '#1a2b8f'); G.addInkStain(0, 0, 5, 30, '#1a2b8f');
  assert(!e.stunT, '彩墨重复覆盖触发了夺地');
});
test('断开尾段不会失源，等待超过一秒仍属于敌方', () => {
  fresh(); G.spawnEnemy('stick', 0, 0); const e = G.enemies[0]; e.sp = 0; e.hitCd = 99; cutLine(e);
  assert(G.inkCellAt(40, 0).owner === 2 && G.inkCellAt(120, 0).owner === 2, '主动覆盖之外的墨迹被错误改写');
  assert(!G.inkCellAt(120, 0).orphan && G.inkCellAt(120, 0).cutIn === 0, '断线仍产生截墨失源状态');
  G.time = 1.01; G.update(0.02);
  assert(G.inkCellAt(120, 0).owner === 2 && !G.inkCellAt(120, 0).orphan, '等待后断线尾段仍被转化');
  assert(G.inkCellAt(40, 0).owner === 2, '仍连接的头部被错误转化');
});
test('击杀不清理或转化既有墨迹，也不产生延迟变色斑块', () => {
  fresh(); G.spawnEnemy('stick', 0, 0); const e = G.enemies[0]; e.sp = 0; cutLine(e); G.killEnemy(e);
  assert(G.inkCellAt(120, 0).owner === 2 && !G.inkCellAt(120, 0).orphan, '死亡转化了远处墨迹');
  G.time = 2; G.update(0.02); G.render();
  assert(G.inkCellAt(120, 0).owner === 2 && !G.inkCellAt(120, 0).orphan, '死亡后出现残留失源或延迟转化');
});
console.log(failed ? 'INK_TACTICS_TEST_FAILURES: ' + failed : 'INK_TACTICS_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
