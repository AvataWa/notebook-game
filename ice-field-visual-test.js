// 冰面留痕：低干扰绘制、近重叠去重与真实减速逻辑回归
const fs = require('fs');
const files = ['battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'build-runtime.js',
  'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js', 'form-passives-runtime.js', 'evolution-runtime.js',
  'support-expansion-runtime.js', 'elemental-support-runtime.js', 'trigger-support-runtime.js', 'build-optimization-runtime.js', 'affix-dedup-runtime.js'];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const visual = { fills: [], strokes: [], arcs: 0, segments: 0 };
let alpha = 1, fillStyle = '', strokeStyle = '';
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k === 'globalAlpha') return alpha;
  if (k === 'fillStyle') return fillStyle;
  if (k === 'strokeStyle') return strokeStyle;
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  return (...args) => {
    if (k === 'arc') visual.arcs++;
    if (k === 'lineTo') visual.segments++;
    if (k === 'fill') visual.fills.push({ alpha, color: fillStyle });
    if (k === 'stroke') visual.strokes.push({ alpha, color: strokeStyle });
  };
}, set(t, k, value) {
  if (k === 'globalAlpha') alpha = value;
  if (k === 'fillStyle') fillStyle = value;
  if (k === 'strokeStyle') strokeStyle = value;
  return true;
} });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = global;
global.addEventListener = () => {};
Object.assign(global, { devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 });
global.document = { getElementById: () => fakeCanvas }; global.requestAnimationFrame = () => {};
eval(src + `\n;globalThis.G = {
  resetGame, update, spawnEnemy,
  get player() { return player; }, get enemies() { return enemies; },
  get state() { return state; }, set state(v) { state = v; }, get gameTime() { return gameTime; }, set gameTime(v) { gameTime = v; },
  get EL() { return window.__elementalSupports; }
};`);
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh() {
  G.resetGame(); G.state = 'play'; G.gameTime = 0; G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 9999;
  G.player.actives = [{ id: 'cola', lvl: 1, supports: [{ id: 'icefield', lvl: 1 }], t: 999, uc: 0 }];
}
function clearVisual() { visual.fills.length = 0; visual.strokes.length = 0; visual.arcs = 0; visual.segments = 0; }

test('近重叠冰面只画一份，完整圆描边替换为低透明度短冰纹', () => {
  fresh(); clearVisual();
  G.EL.state.iceZones.push(
    { x: 100, y: 100, r: 45, t: 2 },
    { x: 105, y: 105, r: 47, t: 2 },
    { x: 250, y: 100, r: 45, t: 0.25 }
  );
  G.EL.draw();
  assert(visual.fills.length === 2 && visual.arcs === 2, '近重叠视觉没有去重：' + visual.fills.length);
  assert(visual.strokes.length === 2 && visual.segments === 6, '每个冰面不是三条短冰纹');
  assert(visual.fills.every(f => f.alpha <= 0.045 + 1e-9), '填充透明度仍过高');
  assert(visual.strokes.every(s => s.alpha <= 0.2 + 1e-9), '冰纹透明度仍过高');
  assert(Math.abs(visual.fills[1].alpha - 0.0225) < 1e-9, '末尾淡出错误');
  assert(alpha === 1, '绘制后透明度没有恢复');
});

test('视觉去重不删除冰面，真实范围减速与持续时间保持不变', () => {
  fresh();
  G.spawnEnemy('stick', 100, 100); const e = G.enemies[G.enemies.length - 1];
  e.hp = e.maxhp = 9999; e.stunT = 999; e.r = 5; e.dmg = 0; e.sp = 0;
  G.EL.state.iceZones.push(
    { x: 100, y: 100, r: 45, t: 2 },
    { x: 105, y: 105, r: 47, t: 2 },
    { x: 250, y: 100, r: 45, t: 2 }
  );
  G.update(0.1);
  assert(G.EL.state.iceZones.length === 3, '绘制去重误删了真实冰面');
  assert(e.elIceFieldT > 0, '范围内敌人没有获得减速');
  assert(G.EL.state.iceZones.every(z => Math.abs(z.t - 1.9) < 1e-9), '冰面持续时间发生变化');
});

test('Boss 攻击计时和冲锋不受冰冻影响，普通走位仍保留减速', () => {
  fresh(); G.player.x = 0; G.player.y = 300;
  G.spawnEnemy('stick', 0, 0); const boss = G.enemies[G.enemies.length - 1];
  Object.assign(boss, { boss: true, huntBoss: false, arch: 'caster', phase: 1, breathCd: 2, meteorCd: 99,
    slowT: 2, elFrostN: 3, elFrostPower: 0.08, elIceFieldT: 1, sp: 40, dmg: 0, stunT: 0, hp: 9999, maxhp: 9999 });
  G.update(0.5);
  assert(Math.abs(boss.breathCd - 1.5) < 1e-9, 'Boss 攻击计时仍被冰冻拉长：' + boss.breathCd);
  assert(boss.y > 0 && boss.y < 20, 'Boss 普通走位的冰冻减速被误移除：' + boss.y);
  assert(boss.elSpBeforeFrost === undefined, '冰冻前速度标记没有在帧末清理');

  fresh(); G.player.x = 500; G.player.y = 0;
  G.spawnEnemy('stick', 0, 0); const charger = G.enemies[G.enemies.length - 1];
  Object.assign(charger, { boss: true, huntBoss: false, arch: 'charger', phase: 1, mode: 'charge', modeT: 0.7,
    summonT: 99, chargeDx: 1, chargeDy: 0, slowT: 2, elFrostN: 3, elFrostPower: 0.08, elIceFieldT: 1,
    sp: 40, dmg: 0, stunT: 0, hp: 9999, maxhp: 9999 });
  G.update(0.1);
  assert(Math.abs(charger.x - 24) < 1e-9, 'Boss 冲锋速度仍受冰冻影响：' + charger.x);
});

console.log(failed ? 'ICE_FIELD_VISUAL_TEST_FAILURES: ' + failed : 'ICE_FIELD_VISUAL_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
