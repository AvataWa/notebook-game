// 必修项回归：主动升级供卡、普通子弹命中去重与纸飞机分裂回打。
const fs = require('fs');
const path = require('path');

const fakeCtx = new Proxy({}, {
  get(t, k) {
    if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    return () => {};
  },
  set() { return true; }
});
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, dataset: {},
  addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 })
};
const stored = Object.create(null);
global.localStorage = {
  getItem: k => Object.prototype.hasOwnProperty.call(stored, k) ? stored[k] : null,
  setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; }, clear() { for (const k of Object.keys(stored)) delete stored[k]; }
};
global.window = global;
Object.assign(global, {
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1,
  innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  location: { search: '' }, requestAnimationFrame() {}, cancelAnimationFrame() {}
});
global.document = {
  getElementById: () => fakeCanvas, createElement: () => fakeCanvas,
  body: { appendChild() {}, style: {} }, documentElement: { style: {} },
  addEventListener() {}, removeEventListener() {}, hidden: false
};
global.Image = class FakeImage { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } addEventListener() {} removeEventListener() {} };
delete global.PointerEvent;

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(f =>
  !['desktop-storage-runtime.js', 'desktop-runtime.js', 'settings-runtime.js', 'narrative-runtime.js'].includes(f));
const src = files.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/'use strict';/g, '')).join('\n');
eval(src + `\n;globalThis.G = {
  resetGame, update, buildOptions, fireBullet, spawnEnemy,
  get player() { return player; }, get enemies() { return enemies; }, get bullets() { return bullets; },
  get cards() { return cards; }, get state() { return state; }, set state(v) { state = v; },
  get D() { return window.OptionDirectorRuntime; },
  set spawnAcc(v) { spawnAcc = v; }, set nextHordeT(v) { nextHordeT = v; }
};`);

// 这些用例只验证供卡与子弹命中去重；关闭随机关卡地形，避免纸卷在命中前挡弹造成偶发零伤害。
if (global.TerrainRuntime) global.TerrainRuntime.active = () => false;

let passed = 0, failed = 0;
const realRandom = Math.random;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); }
  finally { Math.random = realRandom; }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function near(a, b, eps = 0.001) { return Math.abs(a - b) < eps; }
function sceneDebug(e) {
  return JSON.stringify({ state: G.state, terrain: global.TerrainRuntime && global.TerrainRuntime.active(), enemy: { x: e.x, y: e.y, r: e.r, dead: !!e.dead, stunT: e.stunT },
    bullets: G.bullets.map(b => ({ kind: b.kind, x: b.x, y: b.y, life: b.life, hits: b.hits, hitTargetIds: b.hitTargetIds })) });
}
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function fresh(actives = []) {
  G.resetGame(); G.state = 'play';
  G.player.characterId = 'draft'; G.player.characterLevel = 1;
  G.player.level = 1; G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 99999;
  G.player.actives = actives.map(id => ({ id, lvl: 1, supports: [], t: 999, uc: 0 }));
  G.spawnAcc = -9999; G.nextHordeT = 9999;
  // 先完成首次翻页初始化，再放置测试目标，避免目标被安全位置校正移离静止子弹。
  G.update(0);
  return G.player;
}
function target(x = 100, y = 0, r = 60) {
  G.spawnEnemy('stick', x, y);
  const e = G.enemies[G.enemies.length - 1];
  e.hp = e.maxhp = 99999; e.stunT = 999; e.r = r; e.dmg = 0; e.sp = 0;
  return e;
}
function offerRate(actives, samples) {
  fresh(actives);
  Math.random = seeded(20261130 + actives.length);
  let rounds = 0;
  for (let i = 0; i < samples; i++) {
    G.buildOptions();
    if (G.cards.some(c => c.kind === 'active+')) rounds++;
  }
  return rounds / samples;
}

test('单主动与四主动的主动升级出现率进入目标区间', () => {
  const one = offerRate(['cyclone'], 5000);
  const four = offerRate(['cyclone', 'ruler', 'tornado', 'inkrain'], 5000);
  console.log('    主动升级出现率：单主动 ' + (one * 100).toFixed(1) + '%，四主动 ' + (four * 100).toFixed(1) + '%');
  assert(one >= 0.25 && one <= 0.35, '单主动出现率超出 25%—35%：' + one);
  assert(four >= 0.25 && four <= 0.35, '四主动出现率超出 25%—35%：' + four);
});

test('连续三轮没有主动升级时第四轮保底', () => {
  fresh(['cyclone']); Math.random = () => 0.99;
  for (let i = 0; i < 3; i++) {
    G.buildOptions();
    assert(!G.cards.some(c => c.kind === 'active+'), '第 ' + (i + 1) + ' 轮不应随机出现主动升级');
  }
  G.buildOptions();
  assert(G.cards.some(c => c.kind === 'active+'), '第四轮没有触发主动升级保底');
});

test('形态进化升级必定进入三选一', () => {
  const p = fresh(['cyclone']); p.actives[0].lvl = 2; Math.random = seeded(47);
  for (let i = 0; i < 100; i++) {
    G.buildOptions();
    assert(G.cards.some(c => c.kind === 'active+' && c.skill === 'cyclone'), '第 ' + i + ' 轮没有三级进化卡');
  }
});

test('同一颗穿透子弹对同一目标只结算一次', () => {
  fresh(); const e = target();
  G.fireBullet(e.x, e.y, 0, 0, 30, 'ice', { hits: 3, life: 1 });
  for (let i = 0; i < 5; i++) G.update(0.033);
  assert(near(e.maxhp - e.hp, 30), '同一目标伤害错误，实际为 ' + (e.maxhp - e.hp) + '，场景 ' + sceneDebug(e));
});

test('穿透子弹仍可分别命中不同目标', () => {
  fresh(); const first = target(100, 0, 40), second = target(100, 0, 40);
  G.fireBullet(100, 0, 0, 0, 30, 'ice', { hits: 3, life: 1 });
  for (let i = 0; i < 5; i++) G.update(0.033);
  assert(near(first.maxhp - first.hp, 30), '第一个目标伤害错误，实际为 ' + (first.maxhp - first.hp) + '，场景 ' + sceneDebug(first));
  assert(near(second.maxhp - second.hp, 30), '第二个目标伤害错误，实际为 ' + (second.maxhp - second.hp));
});

test('纸飞机同一条分裂链不会回打已经命中的目标', () => {
  fresh(); const e = target(100, 0, 80);
  G.fireBullet(e.x, e.y, 0, 0, 30, 'torn', { hits: 1, gen: 1, extra: 0, life: 1 });
  G.update(0.033);
  const parentDamage = e.maxhp - e.hp;
  assert(near(parentDamage, 30), '纸飞机父弹伤害错误，实际为 ' + parentDamage + '，场景 ' + sceneDebug(e));
  assert(G.bullets.length > 0, '纸飞机父弹命中后没有留下分裂子弹');
  for (let i = 0; i < 12; i++) G.update(0.033);
  assert(near(e.maxhp - e.hp, parentDamage), '分裂子弹回打原目标，伤害为 ' + (e.maxhp - e.hp));
});

console.log(failed ? 'MANDATORY_FIXES_FAILURES: ' + failed : 'MANDATORY_FIXES_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
