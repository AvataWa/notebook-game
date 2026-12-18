// 极简教学：持久化、提前操作、八角色分支、跳过/重看、数值隔离与双端布局
const fs = require('fs');
const files = [
  'battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'slot-progression-runtime.js', 'build-runtime.js',
  'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js',
  'form-passives-runtime.js', 'evolution-runtime.js', 'support-expansion-runtime.js',
  'elemental-support-runtime.js', 'trigger-support-runtime.js', 'build-view.js',
  'meta-config.js', 'character-config.js', 'dive-counter-runtime.js', 'combat-feel-runtime.js',
  'equipment-rework-runtime.js', 'meta-runtime.js', 'character-runtime.js', 'idle-runtime.js',
  'ui-copy.js', 'ui-detail-runtime.js', 'settings-runtime.js', 'desktop-runtime.js', 'loadout-runtime.js',
  'option-director-runtime.js', 'tutorial-runtime.js'
];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const drawTexts = [], drawTextFills = [], listeners = Object.create(null), windowListeners = Object.create(null);
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k in t) return t[k];
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  if (k === 'fillText') return txt => {
    drawTexts.push(String(txt));
    drawTextFills.push({ text: String(txt), color: t.fillStyle, font: t.font });
  };
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {},
  addEventListener(type, fn) { (listeners[type] || (listeners[type] = [])).push(fn); },
  setPointerCapture() {}, releasePointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, right: 375, bottom: 667, width: 375, height: 667 })
};
const stored = Object.create(null);
global.localStorage = { getItem: k => stored[k] || null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
global.window = global; global.PointerEvent = function PointerEvent() {}; global.__coarse = true;
Object.assign(global, {
  addEventListener(type, fn) { (windowListeners[type] || (windowListeners[type] = [])).push(fn); },
  devicePixelRatio: 1, innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: global.__coarse })
});
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `\n;globalThis.G = {
  resetGame, render, resize, update, updateSkills, chargeParry, enterDive, castInkSurge, applyOption, addInkStain,
  get player() { return player; }, get enemies() { return enemies; },
  get state() { return state; }, set state(v) { state = v; },
  get cards() { return cards; }, set cards(v) { cards = v; }, get cardRects() { return cardRects; },
  get levelupPickAfter() { return levelupPickAfter; }, set levelupPickAfter(v) { levelupPickAfter = v; },
  get buildRect() { return buildRect; }, get absorbRect() { return absorbRect; }, get diveRect() { return diveRect; }, get specialRect() { return specialRect; },
  get W() { return W; }, get H() { return H; },
  get T() { return globalThis.TutorialRuntime; }, get S() { return globalThis.SettingsRuntime; },
  get C() { return globalThis.CharacterRuntime; }, get M() { return globalThis.__metaRuntime; }
};`);
let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function mobile() { global.innerWidth = 375; global.innerHeight = 667; global.__coarse = true; G.resize(); }
function desktop() { global.innerWidth = 1280; global.innerHeight = 720; global.__coarse = false; G.resize(); }
function start(id = 'draft', reset = false) {
  G.M.resetAll(); G.C.selectCharacter(id); G.M.beginRun(false);
  if (G.state === 'levelup') G.state = 'play';
  if (reset) G.T.resetAll();
  G.render(); return G.player;
}
function dispatch(pool, type, props) {
  let stopped = false;
  const event = Object.assign({ preventDefault() {}, stopImmediatePropagation() { stopped = true; } }, props);
  for (const fn of pool[type] || []) { fn(event); if (stopped) break; }
  return stopped;
}
function click(rect) {
  return dispatch(listeners, 'pointerdown', { pointerId: 1, clientX: rect.x + rect.w / 2, clientY: rect.y + rect.h / 2 });
}
function chooseOption() {
  G.state = 'levelup'; G.levelupPickAfter = 0;
  G.cards = [{ kind: 'active+', skill: G.player.actives[0].id, name: '强化', desc: '' }];
  G.render(); G.applyOption(0);
}
function completeAuto() {
  G.updateSkills(0.5); G.player.x += 40; G.update(0.016);
}
function intersects(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

test('通用教学按真实动作逐项完成并写入独立存档', () => {
  mobile(); start('draft', true);
  assert(G.T.snapshot().current.id === 'auto', '开局没有先教自动落笔与移动');
  completeAuto(); assert(G.T.progress.common.auto && G.T.snapshot().moved >= 30 && G.T.snapshot().cast, '移动或自动落笔未识别');
  G.addInkStain(G.player.x, G.player.y, 1, 55, '#1a2b8f', false);
  for (let i = 0; i < 200; i++) G.update(0.016);
  assert(G.T.progress.common.ownInk, '自身墨迹教学未完成');
  G.chargeParry(); assert(G.T.progress.common.absorb, '弹反未识别');
  G.enterDive(); assert(G.T.progress.common.dive, '潜墨未识别');
  G.player.special = 100; assert(G.castInkSurge(100, false), '墨潮未真实释放');
  assert(G.T.progress.common.surge, '墨潮未记录');
  chooseOption(); assert(G.T.progress.common.option, '首次三选一未记录');
  G.player.ink = 0; G.update(0.016);
  assert(G.T.progress.common.lowInk && G.T.snapshot().current.id === 'lowInk', '低墨补救未触发');
  assert(G.T.snapshot().current.text === '墨水不足。', '低墨提示仍包含多余机制说明');
  const saved = JSON.parse(stored[G.T.storageKey]);
  assert(saved.version === 1 && Object.values(saved.common).every(Boolean), '通用进度未完整持久化');
});

test('后续开局不整段重播，中途退出保留各步骤', () => {
  start('draft');
  const current = G.T.snapshot().current;
  assert(!current || current.scope !== 'common', '已完成通用教学仍在后续开局重播');
  assert(!G.T.snapshot().cast && G.T.snapshot().moved === 0, '新局战斗状态没有独立重置');
  const saved = JSON.parse(stored[G.T.storageKey]);
  assert(Object.values(saved.common).every(Boolean), '重开丢失了分步骤记录');
});

test('提前完成弹反、潜墨和墨潮会跳过对应步骤', () => {
  start('draft', true);
  G.chargeParry(); G.enterDive(); G.player.special = 100; G.castInkSurge(100, false);
  assert(G.T.progress.common.absorb && G.T.progress.common.dive && G.T.progress.common.surge, '提前动作未记录');
  assert(!G.T.progress.common.auto && G.T.snapshot().current.id === 'auto', '无关步骤被错误跳过');
});

test('三选一重复绘制不会提前吞掉角色差异说明', () => {
  mobile(); start('draft', true);
  G.state = 'levelup'; G.levelupPickAfter = 0;
  G.cards = [{ kind: 'active+', skill: G.player.actives[0].id, name: '强化', desc: '' }];
  G.render(); G.render();
  const tip = G.T.snapshot().current;
  assert(tip && tip.id === 'option' && tip.text.includes('免费重随'), '角色差异说明在首帧后消失');
  assert(!G.T.progress.roles.draft || !G.T.progress.roles.draft.option, '仅绘制就提前记录了角色教学');
  G.applyOption(0);
  assert(G.T.progress.roles.draft.option, '完成选择后没有记录角色教学');
});

test('八名角色差异分别记录，换回角色不重播', () => {
  start('draft', true); chooseOption();
  assert(G.T.progress.roles.draft.option, '无名草稿重随提示未记录');
  start('parry'); G.chargeParry(); assert(G.T.progress.roles.parry.parry, '回锋提示未记录');
  start('dive'); G.enterDive(); assert(G.T.progress.roles.dive.dive, '墨底游提示未记录');
  start('surge'); G.player.special = 100; G.castInkSurge(100, false); assert(G.T.progress.roles.surge.surge, '过曝提示未记录');
  start('summon'); assert(G.T.progress.roles.summon.start, '纸偶师开局提示未记录');
  start('colors'); assert(G.T.progress.roles.colors.start, '四色开局提示未记录');
  G.C.state.colorPalette.phys = true; G.update(0.016); assert(G.T.progress.roles.colors.palette, '四色背剑提示未记录');
  start('single'); chooseOption(); assert(G.T.progress.roles.single.option, '一笔到底提示未记录');
  start('idle'); assert(G.T.progress.roles.idle.start, '挂机者提示未记录');
  for (const id of ['draft', 'parry', 'dive', 'surge', 'summon', 'colors', 'single', 'idle']) {
    start(id); const snap = G.T.snapshot();
    assert(!snap.current || snap.current.scope !== 'role', id + ' 再次使用仍播放角色提示');
    assert(snap.queued === 0, id + ' 仍有排队角色提示');
  }
});

test('四色与挂机者分支不会要求普通弹反或长按', () => {
  start('colors', true);
  assert(G.T.snapshot().excluded.join(',') === 'absorb', '四色弹反分支错误');
  completeAuto();
  const r = G.T._rects(); if (G.T.snapshot().current.scope === 'role') click(r.skip);
  G.T.progress.common.ownInk = true; G.T.progress.common.dive = true;
  const tip = G.T.snapshot().current;
  assert(tip.id === 'surge' && tip.text.includes('点击释放') && !tip.text.includes('长按'), '四色墨潮仍使用普通长按教学');
  start('idle', true);
  assert(G.T.snapshot().excluded.join(',') === 'absorb,dive,surge', '挂机者未跳过三项运墨教学');
  completeAuto();
  assert(G.T.snapshot().current.text.includes('落笔会自动轮转'), '挂机者差异提示错误');
});

test('通用跳过与角色跳过互不影响，设置可重看', () => {
  mobile(); start('parry', true);
  assert(click(G.T._rects().skip), '教学跳过没有拦截自身点击');
  assert(Object.values(G.T.progress.common).every(Boolean), '通用跳过未生效');
  G.chargeParry(); assert(G.T.snapshot().current.scope === 'role', '回锋角色提示未出现');
  click(G.T._rects().skip);
  assert(G.T.progress.roles.parry.parry && !G.T.progress.roles.dive, '角色跳过越界或未完成');
  assert(G.S.open(), '战斗中无法打开设置');
  const layout = G.S.layout(); click(layout.tutorial);
  assert(Object.values(G.T.progress.common).every(v => !v) && Object.keys(G.T.progress.roles).length === 0, '重看教学没有清空独立记录');
  G.S.close(); G.render(); assert(G.T.snapshot().current.id === 'auto', '重看后没有从当前局继续');
});

test('通用跳过后保留四色角色开局提示', () => {
  mobile(); start('colors', true);
  assert(G.T.snapshot().current.id === 'auto', '四色开局没有先显示通用教学');
  click(G.T._rects().skip);
  const tip = G.T.snapshot().current;
  assert(tip && tip.scope === 'role' && tip.id === 'start' && tip.text.includes('不能弹反'), '通用跳过误清了四色角色提示');
});

test('角色跳过后提升已排队的低墨提示', () => {
  mobile(); start('parry', true);
  G.chargeParry();
  assert(G.T.snapshot().current.scope === 'role', '回锋角色提示未显示');
  G.player.ink = 0; G.update(0.016);
  assert(G.T.snapshot().queued === 1, '低墨提示没有进入等待队列');
  click(G.T._rects().skip);
  const tip = G.T.snapshot().current;
  assert(tip && tip.scope === 'common' && tip.id === 'lowInk', '角色跳过后低墨提示没有接续显示');
});

test('教学纸签只拦截跳过小按钮，不吞战斗输入', () => {
  start('draft', true);
  const r = G.T._rects();
  const stopped = dispatch(listeners, 'pointerdown', { pointerId: 8, clientX: r.panel.x + 20, clientY: r.panel.y + 45 });
  assert(!stopped, '纸签正文被当作模态输入拦截');
  assert(G.state === 'play', '纸签正文改变战斗状态');
});

test('教学关键词使用分色富文本并保留角色差异颜色', () => {
  mobile(); start('draft', true); drawTextFills.length = 0; G.render();
  assert(drawTextFills.some(item => item.text === '自动落笔' && item.color === '#1a2b8f' && item.font.startsWith('bold')), '自动落笔没有标蓝加粗');
  assert(drawTextFills.some(item => item.text === '移动' && item.color === '#6c3483'), '移动没有标紫');

  start('draft', true); G.T.progress.common.auto = true; G.T.progress.common.ownInk = true;
  drawTextFills.length = 0; G.render();
  assert(G.T.snapshot().current.id === 'absorb', '没有进入弹反教学');
  assert(G.T.snapshot().current.text.startsWith('怪物发出的红色攻击'), '红色攻击没有明确怪物主语');
  assert(drawTextFills.some(item => item.text === '红色攻击' && item.color === '#c0392b'), '红色攻击没有标红');
  assert(drawTextFills.some(item => item.text === '黑黄攻击' && item.color === '#9a6a00'), '黑黄攻击没有使用独立警告色');
  assert(drawTextFills.some(item => item.text === '吸墨弹反' && item.color === '#1a2b8f'), '吸墨弹反没有标蓝');

  start('parry', true); G.chargeParry(); drawTextFills.length = 0; G.render();
  assert(drawTextFills.some(item => item.text === '精准弹反' && item.color === '#6c3483'), '精准弹反没有标紫');
  assert(drawTextFills.some(item => item.text === '立即落笔' && item.color === '#1a2b8f'), '立即落笔没有标蓝');
});

test('教学层不改玩家或怪物数值', () => {
  start('draft', true);
  const before = JSON.stringify({ hp: G.player.hp, maxhp: G.player.maxhp, dmg: G.player.dmgMul, speed: G.player.speed, ink: G.player.ink });
  for (let i = 0; i < 8; i++) G.render();
  const after = JSON.stringify({ hp: G.player.hp, maxhp: G.player.maxhp, dmg: G.player.dmgMul, speed: G.player.speed, ink: G.player.ink });
  assert(before === after, '显示教学改变了玩家数值');
  const enemyBefore = JSON.stringify(G.enemies.map(e => [e.hp, e.maxhp, e.dmg]));
  G.render(); assert(JSON.stringify(G.enemies.map(e => [e.hp, e.maxhp, e.dmg])) === enemyBefore, '显示教学改变了怪物数值');
});

test('手机与桌面纸签不遮三选一和养成按钮，设置行不重叠', () => {
  for (const resize of [mobile, desktop]) {
    resize(); start('draft', true);
    let r = G.T._rects(); assert(!intersects(r.panel, G.buildRect), '战斗纸签遮住养成按钮');
    G.state = 'levelup'; G.levelupPickAfter = 0;
    G.cards = [{ kind: 'active+', skill: G.player.actives[0].id, name: '强化', desc: '' }];
    G.render(); r = G.T._rects();
    assert(G.cardRects.every(card => !intersects(r.panel, card)), '三选一纸签遮住卡片');
    assert(!intersects(r.panel, G.buildRect), '三选一纸签遮住养成按钮');
    G.state = 'play'; G.S.open(); const settings = G.S.layout();
    assert(settings.tutorial.y + settings.tutorial.h < settings.close.y, '重看教学与返回按钮重叠');
    assert(settings.panel.y >= 0 && settings.panel.y + settings.panel.h <= G.H, '设置面板超出屏幕'); G.S.close();
  }
  mobile();
});

console.log(failed ? 'TUTORIAL_FAILURES: ' + failed : 'TUTORIAL_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
