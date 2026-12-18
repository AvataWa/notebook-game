// 成长主线：五格开场、失败分级、持久化、纸签与双端记忆手账专项测试
const fs = require('fs');
const files = [
  'battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'build-runtime.js',
  'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js',
  'form-passives-runtime.js', 'evolution-runtime.js', 'support-expansion-runtime.js',
  'elemental-support-runtime.js', 'trigger-support-runtime.js', 'build-view.js',
  'meta-config.js', 'character-config.js', 'dive-counter-runtime.js', 'combat-feel-runtime.js',
  'equipment-rework-runtime.js', 'meta-runtime.js', 'character-runtime.js', 'idle-runtime.js',
  'ui-copy.js', 'ui-detail-runtime.js', 'settings-runtime.js', 'desktop-runtime.js', 'loadout-runtime.js',
  'option-director-runtime.js', 'narrative-copy-v2.js', 'growth-narrative-copy.js', 'narrative-runtime.js', 'growth-narrative-runtime.js'
];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const drawTexts = [];
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k in t) return t[k];
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  if (k === 'fillText') return txt => { drawTexts.push(String(txt)); };
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
const listeners = Object.create(null), windowListeners = Object.create(null);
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
  resetGame, render, resize, hurtPlayer,
  get player() { return player; }, get state() { return state; }, set state(v) { state = v; },
  get N() { return globalThis.NarrativeRuntime; }, get GN() { return globalThis.GrowthNarrativeRuntime; },
  get S() { return globalThis.SettingsRuntime; }, get C() { return globalThis.CharacterRuntime; }, get M() { return globalThis.__metaRuntime; }
};`);
let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function mobile() { global.innerWidth = 375; global.innerHeight = 667; global.__coarse = true; G.resize(); }
function desktop() { global.innerWidth = 1280; global.innerHeight = 720; global.__coarse = false; G.resize(); }
function home() {
  if (G.state === 'growthOpening') G.GN.finishOpening();
  if (G.state === 'growthMemory') G.GN.finishPlayback();
  if (G.state === 'narrativeIntro') G.N.finishIntro();
  if (G.state === 'growthJournal') G.GN.closeJournal();
  G.M.goHome(); mobile(); if (!G.S.narrativeEnabled) G.S.toggleNarrative();
}
function startRun(highest = 1, firstBosses = []) {
  home(); G.N.state.progress.openingSeen = true; G.N.state.progress.lastRun = null;
  G.M.data.stats.highestStage = highest; G.M.data.firstBosses = firstBosses.slice();
  G.C.requestRun(); G.C.selectCharacter('draft'); G.C.confirmSelection();
  assert(G.state === 'narrativeIntro', '后续开局未进入原有一句承接');
  assert(G.N.state.intro.lines.length === 2, '后续开局被额外添加长剧情');
  G.N.finishIntro(); assert(G.state === 'play' && G.M.run, '正式战斗未创建');
}
function failRun(record = false, newBoss = false) {
  const highest = G.M.data.stats.highestStage;
  G.player.level = (highest + (record ? 1 : 0)) * 10;
  if (newBoss) G.M.run.bossStages.push(highest);
  G.hurtPlayer(999999, 'enemy', null);
  assert(G.M.settleRun(false), '失败未进入老师判卷');
  G.N.settlementText(false); G.N.settlementText(false);
}
function dispatch(pool, type, props) {
  let stopped = false;
  const event = Object.assign({ preventDefault() {}, stopImmediatePropagation() { stopped = true; } }, props);
  for (const fn of pool[type] || []) { fn(event); if (stopped) break; }
}

test('二十六段均有短版、两格完整版与下一局承接', () => {
  const list = globalThis.GROWTH_NARRATIVE_COPY.MEMORIES;
  assert(list.length === 26, '主记忆数量错误');
  for (const [i, m] of list.entries()) {
    assert(m.title && m.short.length >= 25 && m.short.length <= 75, '短版长度或标题错误：' + (i + 1));
    assert(m.full.length === 2 && m.full.every(x => x.length >= 30), '完整版格数或内容错误：' + (i + 1));
    assert(m.next.length >= 8, '下一局承接缺失：' + (i + 1));
  }
  const opening = globalThis.GROWTH_NARRATIVE_COPY.OPENING;
  assert(opening.length === 5, '五格开场数量错误');
  assert(opening[4].lines.includes('出口就在最后一页。') && !opening[4].lines.join('').includes('透明胶鳐'), '第五格文案仍绑定具体 Boss');
});

test('首次选角进入五格漫画，完成后才创建战斗', () => {
  home(); G.N.state.progress.openingSeen = false; G.GN.growth.openingSeen = false; G.GN.growth.openingRevision = 0;
  G.C.requestRun(); G.C.selectCharacter('parry'); G.C.confirmSelection();
  assert(G.state === 'growthOpening' && G.GN.snapshot().openingIndex === 0, '未进入五格开场');
  assert(!G.M.run, '五格期间提前创建战斗');
  drawTexts.length = 0; G.render();
  assert(drawTexts.includes('第一格 · 明天'), '第一格标题缺失');
  assert(G.GN.growth.openingRevision === 3, '新版漫画修订号未保存');
  for (let i = 0; i < 4; i++) G.GN.advanceOpening();
  assert(G.GN.snapshot().openingIndex === 4 && !G.M.run, '五格前进顺序错误');
  drawTexts.length = 0; G.render();
  assert(drawTexts.includes('击败最终 Boss，就能回到现实。') && drawTexts.includes('开始第 27 次逃离'), '第五格回归现实目标缺失');
  G.GN.finishOpening();
  assert(G.state === 'play' && G.M.run && G.N.state.currentRun, '五格结束后未正确初始化原战斗');
  assert(G.player.characterId === 'parry' && G.player.actives[0].id === 'ruler', '角色与起手丢失');
  assert(!G.N.state.intro && !G.N.state.suppressIntroOnce, '五格后仍叠加黑屏或残留跳过标记');
});

test('旧版四格存档会补看五格，后续开局仍只有短承接', () => {
  home(); G.N.state.progress.openingSeen = true; G.GN.growth.openingSeen = true; G.GN.growth.openingRevision = 2;
  G.C.requestRun(); G.C.selectCharacter('draft'); G.C.confirmSelection();
  dispatch(windowListeners, 'keydown', { key: 'Enter', defaultPrevented: false });
  assert(G.GN.snapshot().openingIndex === 1, '回车没有翻格');
  dispatch(windowListeners, 'keydown', { key: 'Escape', defaultPrevented: false });
  assert(G.state === 'play' && G.M.run, 'Escape 未跳过五格');
  startRun();
  assert(G.N.state.currentRun.growthFirstBosses, '开局 Boss 基线未保存');
});

test('无突破失败只解锁短纸签，不进入长记忆', () => {
  startRun(2); failRun(false);
  assert(G.GN.snapshot().count === 1 && G.GN.snapshot().variants[1] === 'short', '无突破分级错误');
  assert(G.GN.snapshot().pending.variant === 'short', '短版待播放状态错误');
  assert(G.N.homeText() === globalThis.GROWTH_NARRATIVE_COPY.MEMORIES[0].short, '主界面短纸签内容错误');
  G.M.continueSettlement();
  assert(G.state === 'metaHome' && !G.GN.snapshot().playbackId, '无突破仍进入完整记忆');
  drawTexts.length = 0; G.render();
  assert(drawTexts.join('').includes(globalThis.GROWTH_NARRATIVE_COPY.MEMORIES[0].short), '短纸签未完整分行绘制');
  assert(drawTexts.includes('记忆手账 1 / 26'), '手机记忆手账入口缺失');
});

test('刷新最远页才展开两格完整记忆且只解锁一次', () => {
  startRun(2); failRun(true);
  const id = G.GN.snapshot().count;
  assert(id === 2 && G.GN.snapshot().variants[id] === 'full', '破纪录未使用完整版');
  G.M.continueSettlement();
  assert(G.state === 'growthMemory' && G.GN.snapshot().playbackId === id, '收下批改后未进入完整记忆');
  drawTexts.length = 0; G.render();
  assert(drawTexts.includes(globalThis.GROWTH_NARRATIVE_COPY.MEMORIES[id - 1].title), '完整记忆标题未绘制');
  G.GN.advancePlayback(); assert(G.GN.snapshot().playbackIndex === 1, '第二格未到达');
  G.GN.advancePlayback(); assert(G.state === 'metaHome', '完整记忆结束后未回主界面');
  assert(G.GN.snapshot().count === id, '重复结算重复消耗记忆');
  assert(JSON.parse(stored[G.N.progressStorageKey]).growth.count === id, '成长记忆未持久化');
});

test('首次击败新 Boss 即使页面未刷新也使用完整版', () => {
  startRun(3, [1, 2]); failRun(false, true);
  const id = G.GN.snapshot().count;
  assert(G.GN.snapshot().variants[id] === 'full', '新 Boss 未触发完整版');
  G.M.continueSettlement(); G.GN.finishPlayback();
});

test('手机手账真实点击入口、翻页、完整文本与返回', () => {
  home();
  dispatch(listeners, 'pointerdown', { pointerId: 1, clientX: 180, clientY: 549 });
  assert(G.state === 'growthJournal', '手机手账入口不可点击');
  drawTexts.length = 0; G.render();
  assert(drawTexts.includes('记忆手账') && drawTexts.includes('完整记忆'), '手账正文未绘制');
  const before = G.GN.snapshot().journalIndex;
  dispatch(windowListeners, 'keydown', { key: 'ArrowLeft', defaultPrevented: false });
  assert(G.GN.snapshot().journalIndex === before - 1, '手账键盘翻页失败');
  const r = G.GN._rects().journal;
  dispatch(listeners, 'pointerdown', { pointerId: 2, clientX: r.next.x + r.next.w / 2, clientY: r.next.y + r.next.h / 2 });
  assert(G.GN.snapshot().journalIndex === before, '手账下一夜点击失败');
  dispatch(listeners, 'pointerdown', { pointerId: 3, clientX: r.back.x + r.back.w / 2, clientY: r.back.y + r.back.h / 2 });
  assert(G.state === 'metaHome', '手账返回失败');
});

test('桌面手账入口、翻页与 Escape 返回', () => {
  home(); desktop(); drawTexts.length = 0; G.render();
  assert(drawTexts.some(t => t.startsWith('记忆手账')), '桌面手账入口未绘制');
  G.GN.openJournal(); drawTexts.length = 0; G.render();
  assert(drawTexts.includes('记忆手账') && drawTexts.includes('完整记忆'), '桌面手账未实际绘制');
  const before = G.GN.snapshot().journalIndex;
  G.GN.turnJournal(-1); assert(G.GN.snapshot().journalIndex === before - 1, '桌面上一夜失败');
  dispatch(windowListeners, 'keydown', { key: 'Escape', defaultPrevented: false });
  assert(G.state === 'metaHome', '桌面手账 Escape 未返回'); mobile();
});

test('二十六次普通失败也逐段推进且全部进入手账', () => {
  while (G.GN.growth.count < 26) {
    startRun(1); failRun(false); G.M.continueSettlement();
    assert(G.state === 'metaHome', '普通失败意外展开长文');
  }
  const snap = G.GN.snapshot();
  assert(snap.count === 26 && Object.keys(snap.variants).length === 26, '二十六段未完整解锁');
  G.GN.openJournal(); assert(G.GN.snapshot().journalIndex === 26, '手账默认没有定位到最新记忆');
  for (let i = 0; i < 30; i++) G.GN.turnJournal(1);
  assert(G.GN.snapshot().journalIndex === 26, '手账越界');
  for (let i = 0; i < 30; i++) G.GN.turnJournal(-1);
  assert(G.GN.snapshot().journalIndex === 1, '手账无法回到第一夜'); G.GN.closeJournal();
});

test('关闭叙事后仍保存记忆但不强制播放', () => {
  home(); if (!G.S.narrativeEnabled) G.S.toggleNarrative();
  G.S.toggleNarrative();
  G.C.requestRun(); G.C.selectCharacter('draft'); G.C.confirmSelection();
  assert(G.state === 'play', '关闭叙事后仍被开场阻挡');
  G.M.data.stats.highestStage = 1; G.N.state.currentRun.startHighest = 1;
  G.player.level = 20; G.hurtPlayer(999999, 'enemy', null); G.M.settleRun(false); G.N.settlementText(false);
  const before = G.GN.growth.count;
  G.M.continueSettlement();
  assert(G.state === 'metaHome' && !G.GN.snapshot().playbackId, '关闭叙事后仍强制播放完整版');
  assert(G.GN.growth.count === before, '关闭叙事导致额外或遗漏计数');
  G.S.toggleNarrative();
});

console.log(failed ? 'GROWTH_NARRATIVE_FAILURES: ' + failed : 'GROWTH_NARRATIVE_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
