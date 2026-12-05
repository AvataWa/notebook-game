// 满栏过滤与直接装备：不再生成备用库、入库卡或替换页
const fs = require('fs');
const files = [
  'battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'build-runtime.js',
  'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js',
  'form-passives-runtime.js', 'evolution-runtime.js', 'support-expansion-runtime.js', 'elemental-support-runtime.js',
  'trigger-support-runtime.js', 'build-view.js', 'meta-config.js', 'character-config.js',
  'dive-counter-runtime.js', 'combat-feel-runtime.js', 'equipment-rework-runtime.js',
  'meta-runtime.js', 'character-runtime.js', 'ui-copy.js', 'ui-detail-runtime.js',
  'desktop-runtime.js', 'loadout-runtime.js', 'option-director-runtime.js'
];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const drawTexts = [];
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  if (k === 'fillText') return txt => { drawTexts.push(String(txt)); };
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  setPointerCapture() {}, releasePointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, right: 375, bottom: 667, width: 375, height: 667 })
};
const stored = Object.create(null);
global.localStorage = { getItem: k => stored[k] || null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
global.window = global;
global.PointerEvent = function PointerEvent() {};
Object.assign(global, {
  addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667, matchMedia: () => ({ matches: true })
});
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `\n;globalThis.G = { render, buildOptions, applyOption, weightedOptionPicks, cardTypeLabel,
  get player() { return player; }, get state() { return state; }, set state(v) { state = v; },
  get cards() { return cards; }, set cards(v) { cards = v; },
  get levelupPickAfter() { return levelupPickAfter; }, set levelupPickAfter(v) { levelupPickAfter = v; },
  get M() { return window.__metaRuntime; }, get C() { return window.CharacterRuntime; }
};`);
let failed = 0, passed = 0;
const realRandom = Math.random;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); } finally { Math.random = realRandom; } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function active(id, lvl = 1, supports = []) { return { id, lvl, supports, t: 1.25, uc: 4 }; }
function fresh(id = 'draft') {
  Math.random = realRandom;
  G.M.resetAll(); G.C.selectCharacter(id); G.M.beginRun(false);
  if (G.state === 'levelup') G.state = 'play';
  G.player.level = 141;
  G.player.actives = [active('ruler', 5, [{ id: 'brutal', lvl: 5 }, { id: 'swift', lvl: 5 }, { id: 'unleash', lvl: 5 }, { id: 'focus', lvl: 5 }]),
    active('cyclone', 5), active('arc', 5), active('spark', 5)];
  G.state = 'levelup'; G.levelupPickAfter = 0;
  return G.player;
}

test('满主动不再刷新新主动，所有选项都可直接生效', () => {
  const p = fresh(); Math.random = () => 0; G.buildOptions();
  assert(G.cards.length > 0 && !G.cards.some(c => c.kind === 'active'), '满主动仍生成新主动卡');
  assert(G.cards.every(c => !c.acquire && !c.storeOnly), '选项仍携带入库标记');
  assert(!Array.isArray(p.reserve) && !window.AcquisitionRuntime, '备用库或替换模块仍然存在');
});

test('满辅助不再刷新新辅助，满级辅助也不出升级卡', () => {
  const p = fresh(); p.actives = [p.actives[0]];
  for (let i = 0; i < 30; i++) {
    G.buildOptions();
    assert(!G.cards.some(c => c.kind === 'support' || c.kind === 'support+'), '满辅助仍生成新辅助或满级辅助升级');
  }
});

test('加权不重复抽取仍按权重工作且不修改原池', () => {
  const pool = [{ id: 'new', weight: 0.65 }, { id: 'normal', weight: 1 }];
  Math.random = () => 0; assert(G.weightedOptionPicks(pool, 1)[0].id === 'new', '低随机数未按权重命中');
  Math.random = () => 0.7; assert(G.weightedOptionPicks(pool, 1)[0].id === 'normal', '普通卡权重未生效');
  Math.random = () => 0.4;
  const picks = G.weightedOptionPicks(pool, 5);
  assert(picks.length === 2 && new Set(picks.map(c => c.id)).size === 2 && pool.length === 2, '抽卡重复或修改了原选项池');
});

test('有空主动槽时新主动直接装备为一级技能', () => {
  const p = fresh(); p.actives = p.actives.slice(0, 3);
  G.cards = [{ kind: 'active', id: 'cola', name: '可乐', desc: '' }];
  G.applyOption(0);
  assert(G.state === 'play' && p.actives.length === 4 && p.actives[3].id === 'cola' && p.actives[3].lvl === 1, '新主动没有直接装备');
  assert(!Array.isArray(p.reserve), '选择新主动创建了备用库');
});

test('有空辅助槽时新辅助直接镶嵌并保留等级规则', () => {
  const p = fresh(); p.actives = [active('ruler', 3)];
  G.cards = [{ kind: 'support', skill: 'ruler', sup: 'brutal', name: '用力描粗', desc: '' }];
  G.applyOption(0);
  assert(p.actives[0].supports.length === 1 && G.state === 'play', '新辅助没有直接镶嵌');
  assert(p.actives[0].supports[0].id === 'brutal' && p.actives[0].supports[0].lvl === 1, '新辅助内容或等级错误');
});

test('一笔到底满一主动八辅助后不再出现新技能卡', () => {
  const p = fresh('single');
  p.actives = [active('ruler', 12, ['brutal', 'swift', 'unleash', 'focus', 'wide', 'dot', 'giant', 'repeat'].map(id => ({ id, lvl: 5 })))];
  for (let i = 0; i < 30; i++) {
    G.buildOptions();
    assert(!G.cards.some(c => c.kind === 'active' || c.kind === 'support'), '一笔到底满栏后仍生成新技能');
  }
  assert(p.actives.length === 1 && p.actives[0].supports.length === 8, '一笔到底槽位上限被改变');
});

test('选卡输入锁仍然有效，解锁后可直接装备', () => {
  const p = fresh(); p.actives = p.actives.slice(0, 3);
  G.cards = [{ kind: 'active', id: 'cola', name: '可乐', desc: '' }]; G.levelupPickAfter = Date.now() + 10000;
  G.applyOption(0);
  assert(G.state === 'levelup' && p.actives.length === 3, '输入锁期间仍能选卡');
  G.levelupPickAfter = 0; G.applyOption(0);
  assert(p.actives.length === 4 && G.state === 'play', '解锁后没有正常装备');
});

test('卡牌标签与养成页不再出现入库和备用库概念', () => {
  const p = fresh();
  assert(G.cardTypeLabel({ kind: 'active', id: 'cyclone' }) === '新主动', '主动标签仍附加入库信息');
  assert(G.cardTypeLabel({ kind: 'support', skill: 'cyclone', sup: 'brutal' }) === '新辅助', '辅助标签仍附加入库信息');
  G.state = 'play'; __buildView.open(); __buildView.setTab('skills'); drawTexts.length = 0; G.render();
  assert(!drawTexts.some(t => /备用|入库|仓库/.test(t)), '养成页仍有仓库文案');
  assert(!Array.isArray(p.reserve), '养成页创建了备用库数据');
});

console.log(failed ? 'ACQUISITION_TEST_FAILURES: ' + failed : 'ACQUISITION_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
