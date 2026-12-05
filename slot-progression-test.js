// 逐关槽位：4×4 容量、强提示、输入锁、三选一保底与特殊角色专项测试
const fs = require('fs');
const files = [
  'battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'slot-progression-runtime.js',
  'build-runtime.js', 'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js',
  'form-passives-runtime.js', 'evolution-runtime.js', 'support-expansion-runtime.js', 'cyclone-support-runtime.js',
  'elemental-support-runtime.js', 'trigger-support-runtime.js', 'build-view.js', 'meta-config.js', 'character-config.js',
  'dive-counter-runtime.js', 'combat-feel-runtime.js', 'equipment-rework-runtime.js', 'boss-set-runtime.js',
  'build-optimization-runtime.js', 'affix-dedup-runtime.js', 'meta-runtime.js',
  'character-runtime.js', 'idle-runtime.js', 'ui-copy.js', 'ui-detail-runtime.js',
  'desktop-runtime.js', 'loadout-runtime.js', 'option-director-runtime.js',
  'affix-quality-config.js', 'affix-quality-runtime.js'
];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const drawTexts = [], keyHandlers = [], windowPointers = [];
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  if (k === 'fillText') return txt => { drawTexts.push(String(txt)); };
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, right: 375, bottom: 667, width: 375, height: 667 })
};
const stored = Object.create(null);
global.localStorage = { getItem: k => stored[k] || null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
global.window = global;
global.PointerEvent = function PointerEvent() {};
Object.assign(global, {
  addEventListener(type, fn, options) {
    const capture = options === true || options && options.capture;
    if (type === 'keydown') keyHandlers.push({ fn, capture });
    if (type === 'pointerdown') windowPointers.push({ fn, capture });
  },
  devicePixelRatio: 1, innerWidth: 375, innerHeight: 667, matchMedia: () => ({ matches: true })
});
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `\n;globalThis.G = {
  buildOptions, applyOption, render, update, activeCap, supportCap, buildStage,
  get player() { return player; }, get state() { return state; }, set state(v) { state = v; },
  get cards() { return cards; }, get levelupPickAfter() { return levelupPickAfter; }, set levelupPickAfter(v) { levelupPickAfter = v; },
  get curStage() { return curStage; }, set curStage(v) { curStage = v; },
  get M() { return window.__metaRuntime; }, get C() { return window.CharacterRuntime; }, get S() { return window.SlotProgressionRuntime; }
};`);
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh(id = 'draft') {
  G.M.resetAll(); G.C.selectCharacter(id); G.M.beginRun(false);
  if (G.state === 'levelup') G.state = 'play';
  G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 9999;
  return G.player;
}
function event(key) {
  return { key, repeat: false, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; } };
}
function press(key) {
  const e = event(key);
  for (const h of keyHandlers.filter(h => h.capture)) { h.fn(e); if (e.stopped) return e; }
  for (const h of keyHandlers.filter(h => !h.capture)) { h.fn(e); if (e.stopped) return e; }
  return e;
}
function dismissNow() {
  const realNow = Date.now; Date.now = () => realNow() + 1201;
  try { return G.S.dismiss(); } finally { Date.now = realNow; }
}
function guaranteed() { return G.cards.find(c => c.slotGuarantee); }

test('普通角色第 1～15 关严格按表扩展，之后保持 4×4', () => {
  const expected = [
    [2, 2, 0, 0], [3, 2, 0, 0], [3, 3, 0, 0], [3, 3, 0, 0], [3, 3, 1, 0], [3, 3, 2, 0], [4, 3, 2, 0],
    [4, 3, 2, 0], [4, 4, 2, 0], [4, 4, 3, 0], [4, 4, 3, 1], [4, 4, 3, 2],
    [4, 4, 4, 2], [4, 4, 4, 3], [4, 4, 4, 4]
  ];
  expected.forEach((supports, i) => {
    const c = G.S.capacities(i + 1, 'draft');
    assert(JSON.stringify(c.supports) === JSON.stringify(supports), '第 ' + (i + 1) + ' 关辅助容量错误');
    const active = i < 3 ? 2 : (i < 7 ? 3 : 4);
    assert(c.active === active, '第 ' + (i + 1) + ' 关主动容量错误');
  });
  for (let stage = 16; stage <= 21; stage++) {
    const c = G.S.capacities(stage, 'draft');
    assert(c.active === 4 && c.supports.every(n => n === 4) && !G.S.unlockAt(stage, 'draft'), '第 ' + stage + ' 关出现虚假扩展');
  }
});

test('第 2～15 关共十四次真实扩容，主动只在新栏位开放时出现', () => {
  const unlocks = Array.from({ length: 14 }, (_, i) => G.S.unlockAt(i + 2, 'draft'));
  assert(unlocks.every(Boolean), '十四次扩容存在空缺');
  assert(unlocks.filter(u => u.type === 'active').map(u => u.stage).join(',') === '4,8', '主动扩展关卡错误');
  assert(G.S.unlockAt(2, 'draft').before === 2 && G.S.unlockAt(2, 'draft').after === 3, '第 2 关数量文案错误');
  assert(G.S.unlockAt(4, 'draft').activeIndex === 2 && G.S.unlockAt(8, 'draft').activeIndex === 3, '新主动栏位错误');
});

test('一笔到底保持单主动，第 6、10 关扩到七、八辅助；挂机者按普通表扩主动', () => {
  assert(G.S.capacities(1, 'single').supports[0] === 6 && G.S.capacities(6, 'single').supports[0] === 7 && G.S.capacities(10, 'single').supports[0] === 8, '一笔到底辅助梯度错误');
  assert(G.S.capacities(21, 'single').active === 1 && G.S.unlockAt(6, 'single').type === 'support' && G.S.unlockAt(10, 'single').after === 8, '一笔到底扩展提示错误');
  assert(G.S.capacities(1, 'idle').active === 2 && G.S.capacities(4, 'idle').active === 3 && G.S.capacities(8, 'idle').active === 4, '挂机者主动梯度错误');
});

test('扩容强提示锁定数字键，1.2 秒后空格才关闭且同页不重复', () => {
  const p = fresh(); p.level = 11; G.curStage = 1; G.update(0.016);
  assert(G.state === 'slotUnlock' && G.curStage === 2 && G.S.notice.after === 3, '真实翻页未进入第 2 关强提示');
  assert(!G.S.dismiss() && G.state === 'slotUnlock', '输入锁期间可以关闭');
  assert(press('1').stopped && G.state === 'slotUnlock', '数字键穿透强提示');
  const realNow = Date.now; Date.now = () => realNow() + 1201;
  try { assert(press(' ').stopped && G.state === 'play' && !G.S.notice && G.S.badge, '空格没有在锁后关闭提示'); }
  finally { Date.now = realNow; }
  assert(!G.S.onStage(2) && G.state === 'play' && G.S.guarantees.length === 1, '同一关重复弹提示或重复保底');
});

test('辅助扩容后的首轮三选一必含当前栏位可用辅助，并能直接镶到第三格', () => {
  const p = fresh(); p.actives[0].supports = [{ id: 'brutal', lvl: 1 }, { id: 'swift', lvl: 1 }];
  G.curStage = 2; G.S.onStage(2); dismissNow(); G.state = 'levelup'; G.buildOptions();
  const card = guaranteed();
  assert(card && card.kind === 'support' && card.skill === p.actives[0].id && !('acquire' in card), '辅助保底不存在或不能直接装备');
  assert(card.quality && G.S.guarantees.length === 0, '保底没有经过品质装饰或没有消费');
  const statIds = ['dmg', 'haste', 'spd', 'hpup', 'magnet', 'crit', 'absorbdmg', 'surgedmg', 'inkmax', 'range'];
  assert(G.cards.some(c => c.kind === 'passive' && statIds.includes(c.id)), '前期属性保底顶掉了扩容辅助');
  G.levelupPickAfter = 0; G.applyOption(G.cards.indexOf(card));
  assert(p.actives[0].supports.length === 3 && G.supportCap(0) === 3, '保底辅助没有直接装到第三格');
});

test('第 4、8 关主动扩容保底都可直接装备，不创建备用库', () => {
  for (const stage of [4, 8]) {
    const p = fresh();
    p.actives = Array.from({ length: stage === 4 ? 2 : 3 }, (_, i) => ({ id: ['cyclone', 'ruler', 'arc'][i], lvl: 1, supports: [], t: 1, uc: 0 }));
    G.curStage = stage; G.S.onStage(stage); dismissNow(); G.state = 'levelup'; G.buildOptions();
    const card = guaranteed();
    assert(card && card.kind === 'active' && !('acquire' in card), '第 ' + stage + ' 关主动保底错误');
    G.levelupPickAfter = 0; G.applyOption(G.cards.indexOf(card));
    assert(p.actives.length === (stage === 4 ? 3 : 4) && !Array.isArray(p.reserve), '第 ' + stage + ' 关主动没有直接装备或创建了备用库');
  }
});

test('辅助目标栏位尚未装备主动时保留保底，不伪造候选', () => {
  fresh(); G.curStage = 5; G.S.onStage(5); dismissNow(); G.state = 'levelup'; G.buildOptions();
  assert(G.S.guarantees.length === 1 && G.S.guarantees[0].activeIndex === 2 && !guaranteed(), '空三号位伪造了辅助保底');
});

test('一笔到底第 6 关也暂停并强提示，Boss 挑战只应用容量不补播历史提示', () => {
  fresh('single'); G.S.onStage(6);
  assert(G.state === 'slotUnlock' && G.S.notice.before === 6 && G.S.notice.after === 7, '一笔到底缺少第 6 关强提示');
  fresh('draft'); G.M.beginBossTest(8);
  assert(G.state === 'play' && !G.S.notice && G.S.guarantees.length === 0 && G.activeCap() === 4, 'Boss 挑战补播了历史提示');
  assert(JSON.stringify([0, 1, 2, 3].map(i => G.supportCap(i))) === '[4,3,2,0]', 'Boss 挑战没有按目标关应用容量');
});

test('提示绘制单选构筑卡和数量，新槽位徽标在打开养成后消除', () => {
  fresh(); G.S.onStage(2); drawTexts.length = 0; G.render();
  assert(drawTexts.includes('构筑扩展') && drawTexts.some(t => t.includes('辅助槽  2  →  3')), '强提示缺少关键文案');
  dismissNow(); G.render(); assert(G.S.badge && drawTexts.includes('新槽位'), '关闭后没有保留新槽位徽标');
  assert(window.__buildView.open() && !G.S.badge && G.state === 'build', '打开养成没有消除徽标');
});

console.log(failed ? 'SLOT_PROGRESSION_TEST_FAILURES: ' + failed : 'SLOT_PROGRESSION_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
