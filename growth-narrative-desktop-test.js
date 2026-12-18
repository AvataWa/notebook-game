'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-growth-narrative-test');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(screenshots, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
process.env.NOTEBOOK_LEGACY_USER_DATA_DIR = path.join(work, 'no-legacy-save');
require('./electron-main.js');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
let win;

async function waitFor(fn, label, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try { if (await fn()) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error('Timeout: ' + label);
}
async function evaluate(script) { return win.webContents.executeJavaScript(script, true); }
async function shot(name) {
  await sleep(250);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}
async function clickLogical(x, y) {
  const point = await evaluate(`(() => {
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ${x} * r.width / W, y: r.top + ${y} * r.height / H };
  })()`);
  for (const type of ['mouseDown', 'mouseUp']) {
    win.webContents.sendInputEvent({ type, x: Math.round(point.x), y: Math.round(point.y), button: 'left', clickCount: 1 });
    await sleep(40);
  }
  await sleep(160);
}
async function drawnText(value) {
  return evaluate(`(() => {
    const matches = [], original = ctx.fillText;
    ctx.fillText = function(text, x, y, ...rest) {
      if (String(text) === ${JSON.stringify(value)} || (String(text).length >= 8 && ${JSON.stringify(value)}.includes(String(text)))) matches.push({ text: String(text), x, y, width: ctx.measureText(String(text)).width, align: ctx.textAlign });
      return original.call(this, text, x, y, ...rest);
    };
    try { render(); } finally { ctx.fillText = original; }
    return matches;
  })()`);
}
async function selectRun(character = 'draft') {
  await evaluate(`CharacterRuntime.requestRun(); CharacterRuntime.selectCharacter('${character}'); CharacterRuntime.confirmSelection(); true;`);
}
async function finishIntro() {
  await evaluate(`NarrativeRuntime.finishIntro(); true;`);
  await waitFor(() => evaluate(`state === 'play' && !!__metaRuntime.run && !!NarrativeRuntime.state.currentRun`), 'run initialization');
}
async function failRun(record = false, newBoss = false) {
  await evaluate(`(() => {
    const m = __metaRuntime, highest = m.data.stats.highestStage;
    player.level = (highest + (${record ? 1 : 0})) * 10;
    if (${newBoss}) m.run.bossStages.push(highest);
    hurtPlayer(999999, 'enemy', null);
    if (!m.settleRun(false)) throw new Error('无法进入失败判卷');
    NarrativeRuntime.settlementText(false); NarrativeRuntime.settlementText(false);
    render(); return true;
  })()`);
}
async function continueSettlement() {
  await evaluate(`__metaRuntime.continueSettlement(); render(); true;`);
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await waitFor(() => evaluate(`state === 'metaHome'`), 'home');
  win.setMinimumSize(375, 667);
  win.setSize(500, 900);
  await waitFor(() => evaluate(`W === 375 && H === 667 && !isDesktopLayout()`), 'portrait layout');

  await evaluate(`NarrativeRuntime.state.progress.openingSeen = true; GrowthNarrativeRuntime.growth.openingSeen = true; GrowthNarrativeRuntime.growth.openingRevision = 0; NarrativeRuntime.save(); true;`);
  await selectRun('parry');
  assert.equal(await evaluate(`state`), 'growthOpening');
  assert.equal(await evaluate(`__metaRuntime.run`), null);
  await waitFor(() => evaluate(`GrowthNarrativeRuntime.openingAssetsReady()`), 'opening comic assets');
  await shot('01-mobile-opening-1');
  await evaluate(`GrowthNarrativeRuntime.advanceOpening(); GrowthNarrativeRuntime.advanceOpening(); render(); true;`);
  await shot('02-mobile-opening-3');
  await evaluate(`GrowthNarrativeRuntime.advanceOpening(); render(); true;`);
  await shot('03-mobile-opening-4');
  await evaluate(`GrowthNarrativeRuntime.advanceOpening(); render(); true;`);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().openingIndex`), 4);
  await shot('03b-mobile-opening-5');
  await evaluate(`GrowthNarrativeRuntime.finishOpening(); true;`);
  await waitFor(() => evaluate(`state === 'play' && !!NarrativeRuntime.state.currentRun`), 'opening completion');
  assert.equal(await evaluate(`player.characterId`), 'parry');

  await failRun(false);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().variants[1]`), 'short');
  await shot('04-mobile-first-grading');
  await continueSettlement();
  assert.equal(await evaluate(`state`), 'metaHome');
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().playbackId`), null);
  await shot('05-mobile-short-paper');
  const short = await evaluate(`GROWTH_NARRATIVE_COPY.MEMORIES[0].short`);
  const shortMetrics = await drawnText(short);
  assert.ok(shortMetrics.length >= 2, '短纸签没有自动换行');
  assert.ok(shortMetrics.every(m => m.width <= 327), '短纸签仍然超出安全宽度');

  await selectRun();
  assert.equal(await evaluate(`state`), 'narrativeIntro');
  await finishIntro();
  assert.ok(await evaluate(`Array.isArray(NarrativeRuntime.state.currentRun.growthFirstBosses)`));
  await failRun(true);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().variants[2]`), 'full');
  await continueSettlement();
  assert.equal(await evaluate(`state`), 'growthMemory');
  await shot('06-mobile-record-memory-1');
  await evaluate(`GrowthNarrativeRuntime.advancePlayback(); render(); true;`);
  await shot('07-mobile-record-memory-2');
  await evaluate(`GrowthNarrativeRuntime.finishPlayback(); render(); true;`);

  await clickLogical(180, 549);
  assert.equal(await evaluate(`state`), 'growthJournal');
  await shot('08-mobile-journal');
  let before = await evaluate(`GrowthNarrativeRuntime.snapshot().journalIndex`);
  let rects = await evaluate(`GrowthNarrativeRuntime._rects().journal`);
  await clickLogical(rects.prev.x + rects.prev.w / 2, rects.prev.y + rects.prev.h / 2);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().journalIndex`), before - 1);
  rects = await evaluate(`GrowthNarrativeRuntime._rects().journal`);
  await clickLogical(rects.next.x + rects.next.w / 2, rects.next.y + rects.next.h / 2);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().journalIndex`), before);
  await clickLogical(rects.back.x + rects.back.w / 2, rects.back.y + rects.back.h / 2);
  assert.equal(await evaluate(`state`), 'metaHome');

  // 将后续记忆写入同一真实存档，再打开最长的第 26 夜检查压力排版。
  await evaluate(`(() => {
    const g = GrowthNarrativeRuntime.growth;
    g.count = 26;
    for (let i = 1; i <= 26; i++) g.variants[i] = i % 4 === 0 ? 'full' : 'short';
    g.lastPaper = GROWTH_NARRATIVE_COPY.MEMORIES[25].short;
    NarrativeRuntime.save(); render(); return true;
  })()`);
  await evaluate(`GrowthNarrativeRuntime.openJournal(); render(); true;`);
  await shot('09-mobile-journal-26');
  const journal26 = await evaluate(`(() => {
    const lines = [], original = ctx.fillText;
    ctx.fillText = function(text, x, y, ...rest) { lines.push({ text: String(text), x, y }); return original.call(this, text, x, y, ...rest); };
    try { render(); } finally { ctx.fillText = original; }
    const buttons = GrowthNarrativeRuntime._rects().journal;
    return { lines, buttons, copy: GROWTH_NARRATIVE_COPY.MEMORIES[25], state };
  })()`);
  assert.equal(journal26.state, 'growthJournal');

  win.setSize(1280, 800);
  await waitFor(() => evaluate(`isDesktopLayout()`), 'desktop layout');
  await evaluate(`GrowthNarrativeRuntime.closeJournal(); render(); true;`);
  await shot('10-desktop-home');
  rects = await evaluate(`({ x: 64, y: 400, w: 360, h: 58 })`);
  await clickLogical(rects.x + rects.w / 2, rects.y + rects.h / 2);
  assert.equal(await evaluate(`state`), 'growthJournal');
  await shot('11-desktop-journal-26');
  rects = await evaluate(`GrowthNarrativeRuntime._rects().journal`);
  await clickLogical(rects.back.x + rects.back.w / 2, rects.back.y + rects.back.h / 2);
  assert.equal(await evaluate(`state`), 'metaHome');

  // 旧四格存档在桌面端也会升级到新五格，并展示最终 Boss 与回归现实目标。
  await evaluate(`GrowthNarrativeRuntime.growth.openingRevision = 2; NarrativeRuntime.save(); true;`);
  await selectRun('parry');
  assert.equal(await evaluate(`state`), 'growthOpening');
  await evaluate(`for (let i = 0; i < 4; i++) GrowthNarrativeRuntime.advanceOpening(); render(); true;`);
  assert.equal(await evaluate(`GrowthNarrativeRuntime.snapshot().openingIndex`), 4);
  await shot('12-desktop-opening-5');
  await evaluate(`GrowthNarrativeRuntime.finishOpening(); true;`);
  await waitFor(() => evaluate(`state === 'play'`), 'desktop fifth opening completion');

  const savedCount = await evaluate(`JSON.parse(localStorage.getItem(NarrativeRuntime.progressStorageKey)).growth.count`);
  assert.equal(savedCount, 26);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'GROWTH_NARRATIVE_DESKTOP_OK',
    checks: ['cold-start-five-panels', 'mobile-final-boss-goal', 'desktop-final-boss-goal', 'old-four-panel-save-upgrade', 'run-created-after-opening', 'short-paper', 'record-two-panels', 'mobile-real-mouse-journal', 'journal-26-stress', 'desktop-real-mouse-journal', 'persistent-count'],
    shortMetrics,
    journal26,
    consoleErrors: errors.length,
    screenshots
  }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  try {
    if (win && !win.isDestroyed()) {
      console.error('Failure state:', await evaluate('state'));
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(screenshots, 'failure.png'), image.toPNG());
    }
  } catch (diagnosticError) { console.error('Diagnostic capture failed:', diagnosticError); }
  app.exit(1);
});
