// 四系异常视觉回归：只读战斗状态、缓存绕路、真实燃烧跳字与 Boss 顶栏。
'use strict';
const fs = require('fs');
const path = require('path');
let mainDrawImages = 0;
function makeCtx(main = false) {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') return txt => ({ width: String(txt).length * 6 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (k === 'drawImage' && main) return () => { mainDrawImages++; };
      return () => {};
    }, set() { return true; }
  });
}
function makeCanvas(main = false) {
  const context = makeCtx(main);
  return { getContext: () => context, width: 0, height: 0, style: {}, dataset: {},
    addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
}
const mainCanvas = makeCanvas(true), stored = Object.create(null);
global.localStorage = { getItem: k => stored[k] || null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
global.window = global;
Object.assign(global, { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), location: { search: '' },
  requestAnimationFrame() {}, cancelAnimationFrame() {} });
global.document = { getElementById: () => mainCanvas, createElement: () => makeCanvas(false),
  body: { appendChild() {}, style: {} }, documentElement: { style: {} }, addEventListener() {}, removeEventListener() {}, hidden: false };
global.Image = class FakeImage { constructor() { this.complete = false; this.naturalWidth = 0; } addEventListener() {} };
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1])
  .filter(f => !['desktop-storage-runtime.js', 'desktop-runtime.js', 'settings-runtime.js', 'narrative-runtime.js'].includes(f));
const src = files.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/'use strict';/g, '')).join('\n');
eval(src + `\n;globalThis.G = {
  resetGame, update, spawnEnemy, hurtEnemy, drawEnemy, drawHUD, setRenderQuality,
  get player() { return player; }, get enemies() { return enemies; }, get floats() { return floats; },
  get state() { return state; }, set state(v) { state = v; }, get gameTime() { return gameTime; },
  set spawnAcc(v) { spawnAcc = v; }, set nextHordeT(v) { nextHordeT = v; },
  get F() { return window.ElementalStatusFxRuntime; }, get D() { return window.AffixDedupRuntime; },
  get cacheSize() { return enemySpriteCache.size; },
  get telegraph() { return drawMeleeTelegraph; }, set telegraph(v) { drawMeleeTelegraph = v; }
};`);
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n').slice(0, 3).join('\n')); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh(skill = 'cyclone', supports = []) {
  G.resetGame(); G.state = 'play'; G.spawnAcc = -9999; G.nextHordeT = 9999;
  G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 99999; G.player.crit = 0; G.player.characterId = 'draft';
  G.player.actives = [{ id: skill, lvl: 1, supports: supports.map(id => ({ id, lvl: 1 })), t: 999, uc: 0 }];
}
function target(boss = false) {
  G.spawnEnemy('stick', 250, 250); const e = G.enemies[G.enemies.length - 1];
  e.hp = e.maxhp = 9999; e.stunT = 0; e.r = 18; e.dmg = 0; e.sp = 0; e.flash = e.squash = e.ink = e.dotT = e.shotWindup = 0;
  if (boss) { e.boss = true; e.name = '测试 Boss'; e.huntBoss = false; }
  return e;
}
function snapshot(e) {
  return JSON.stringify({ hp: e.hp, x: e.x, y: e.y, r: e.r, pressure: e.dedupPressureN, pressureT: e.dedupPressureT,
    breakN: e.dedupBreakN, breakT: e.dedupBreakT, burns: e.elBurns, frost: e.elFrostN, frostT: e.elFrostT, stun: e.stunT });
}
function allStatuses(e) {
  e.dedupPressureT = e.dedupBreakT = 3; e.dedupPressureN = 2; e.dedupBreakN = 1;
  e.elBurns = [{ skill: 'volcanic', t: 2.5, dps: 2, hit: 100 }];
  e.elFrostT = 2; e.elFrostN = 3; e.stunT = 0.4;
  G.D.state.thunderStreak.arc = { t: G.gameTime, ids: new Set([e.id, 901, 902]) };
  G.D.state.thunderStatic.arc = { t: G.gameTime, ids: new Set([e.id, 901]) };
}

test('四系异常身体与层数绘制不修改任何战斗字段', () => {
  const cases = ['phys', 'fire', 'ice', 'thunder'];
  for (const kind of cases) {
    fresh(); const e = target();
    if (kind === 'phys') { e.dedupPressureT = e.dedupBreakT = 3; e.dedupPressureN = 2; e.dedupBreakN = 1; }
    if (kind === 'fire') e.elBurns = [{ skill: 'volcanic', t: 2.5, dps: 2, hit: 100 }];
    if (kind === 'ice') { e.elFrostT = 2; e.elFrostN = 3; e.stunT = 0.4; }
    if (kind === 'thunder') {
      G.D.state.thunderStreak.arc = { t: G.gameTime, ids: new Set([e.id, 901, 902]) };
      G.D.state.thunderStatic.arc = { t: G.gameTime, ids: new Set([e.id, 901]) };
    }
    const before = snapshot(e); assert(G.F.active(e), kind + ' 未识别异常');
    G.F.drawBody(e); G.F.drawHud(e); assert(snapshot(e) === before, kind + ' 绘制修改了战斗字段');
  }
});

test('寒霜远怪复用共享身体缓存，动态异常独立叠加且不污染缓存', () => {
  fresh(); G.setRenderQuality(1); const e = target();
  const baseBody = G.F.drawBody, baseHud = G.F.drawHud;
  let bodyCalls = 0, hudCalls = 0;
  G.F.drawBody = enemy => { bodyCalls++; return baseBody(enemy); };
  G.F.drawHud = enemy => { hudCalls++; return baseHud(enemy); };
  try {
    let before = mainDrawImages; G.drawEnemy(e);
    assert(mainDrawImages === before + 1 && bodyCalls === 1 && hudCalls === 1, '无异常远怪没有走缓存');
    e.elFrostT = 2; e.elFrostN = 3;
    bodyCalls = hudCalls = 0; before = mainDrawImages; G.drawEnemy(e);
    assert(mainDrawImages > before + 1, '寒霜远怪没有叠加独立冰晶图层');
    assert(bodyCalls === 1 && hudCalls === 1, '缓存生成时烘入了异常，或动态异常未独立叠加');
    const iceSprites = G.F.state.iceCrystalCache.size;
    G.drawEnemy(e); assert(G.F.state.iceCrystalCache.size === iceSprites, '相同冰晶没有复用手绘图层');
    const clean = target(); clean.walk = e.walk;
    bodyCalls = hudCalls = 0; before = mainDrawImages; G.drawEnemy(clean);
    assert(mainDrawImages === before + 1 && G.cacheSize === 1, '相同动作帧没有跨异常状态复用');
    assert(bodyCalls === 1 && hudCalls === 1, '无异常怪读取缓存时重复绘制了异常');
  } finally {
    G.F.drawBody = baseBody; G.F.drawHud = baseHud;
  }
});

test('缓存身体上的异常叠层完成后才绘制攻击预警', () => {
  fresh(); G.setRenderQuality(1); const e = target(); e.elFrostT = 2; e.elFrostN = 3; e.swingT = 0.2;
  const baseBody = G.F.drawBody, baseHud = G.F.drawHud, baseTelegraph = G.telegraph, order = [];
  G.F.drawBody = enemy => { order.push('body'); return baseBody(enemy); };
  G.F.drawHud = enemy => { order.push('hud'); return baseHud(enemy); };
  G.telegraph = () => { order.push('telegraph'); };
  try {
    G.drawEnemy(e); assert(order.join(',') === 'body,hud,telegraph', '预警被异常表现遮住或丢失：' + order.join(','));
  } finally {
    G.F.drawBody = baseBody; G.F.drawHud = baseHud; G.telegraph = baseTelegraph;
  }
});

test('低画质保留身体标识与 HUD，多系并存不报错', () => {
  fresh(); G.setRenderQuality(2); const e = target(); allStatuses(e); const before = snapshot(e);
  assert(G.F.statuses(e).length === 6, '多系状态数量错误');
  G.F.drawBody(e); G.F.drawHud(e); assert(snapshot(e) === before, '低画质绘制修改了战斗字段');
});

test('燃烧跳字只汇总实际 dealt，不重复扣血', () => {
  fresh('volcanic', ['fireburn']); const e = target(); const hp = e.hp;
  G.F.recordBurnDamage(e, 2.4, 0.3); assert(e.hp === hp && !G.floats.some(f => f.weak), '未到累计时间提前跳字');
  G.F.recordBurnDamage(e, 2.4, 0.3);
  const float = G.floats.find(f => f.weak && f.mergeKey === 'dot:' + e.id + ':fireburn');
  assert(e.hp === hp && float && float.mergeAmount === 4.8, '燃烧跳字数值或生命结算错误');
});

test('真实燃烧结算经过反馈回调，伤害只扣一次', () => {
  fresh('volcanic', ['fireburn']); const e = target(); e.hp = e.maxhp = 1000;
  G.hurtEnemy(e, 100, 0, 0, 0, 0, 0, 0, '#000', false, 'volcanic');
  const afterHit = e.hp; assert(afterHit === 900 && e.elBurns.length === 1, '燃烧没有由真实命中附加');
  G.update(0.3); const afterFirst = e.hp; assert(afterFirst < afterHit && G.F.state.burnFeedback.size === 1, '首段燃烧未结算');
  G.update(0.3); const afterSecond = e.hp;
  assert(afterSecond < afterFirst && G.floats.some(f => f.weak && f.mergeAmount > 0), '累计燃烧跳字未生成');
  const beforeDraw = e.hp; G.F.drawBody(e); G.F.drawHud(e); assert(e.hp === beforeDraw, '绘制额外扣血');
});

test('Boss 顶栏为异常扩位，普通与桌面布局均可绘制', () => {
  fresh(); const e = target(true); allStatuses(e);
  assert(G.F.bossHudExtra(e, false) > 0 && G.F.bossHudExtra(e, true) > 0, 'Boss 没有预留异常行');
  G.F.drawBossHud(e, false); G.F.drawBossHud(e, true); G.drawHUD();
});

test('重开清空燃烧视觉状态', () => {
  fresh('volcanic', ['fireburn']); const e = target(); G.F.recordBurnDamage(e, 1, 0.1);
  assert(G.F.state.burnFeedback.size === 1, '燃烧反馈未记录'); G.resetGame();
  assert(G.F.state.burnFeedback.size === 0, '重开后残留燃烧反馈');
});

console.log(failed ? 'ELEMENTAL_STATUS_FX_FAILURES: ' + failed : 'ELEMENTAL_STATUS_FX_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
