'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-tutorial-test');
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
  await sleep(180);
}
async function clickRect(rect) { await clickLogical(rect.x + rect.w / 2, rect.y + rect.h / 2); }
async function startCharacter(id, play = true, resetTutorial = false) {
  await evaluate(`(() => {
    NarrativeRuntime.state.progress.openingSeen = true;
    GrowthNarrativeRuntime.growth.openingSeen = true;
    GrowthNarrativeRuntime.growth.openingRevision = 3;
    NarrativeRuntime.save();
    CharacterRuntime.requestRun();
    CharacterRuntime.selectCharacter('${id}');
    CharacterRuntime.confirmSelection();
    if (state === 'growthOpening') GrowthNarrativeRuntime.finishOpening();
    if (state === 'narrativeIntro') NarrativeRuntime.finishIntro();
    if (${play} && state === 'levelup') state = 'play';
    if (!${play} && state === 'play') { state = 'levelup'; buildOptions(); levelupPickAfter = 0; }
    if (${resetTutorial}) TutorialRuntime.resetAll();
    render(); return state;
  })()`);
  await waitFor(() => evaluate(`state === '${play ? 'play' : 'levelup'}'`), id + ' run state');
}
async function savedProgress() {
  return evaluate(`JSON.parse((globalThis.NotebookStorage ? NotebookStorage.getItem(TutorialRuntime.storageKey) : localStorage.getItem(TutorialRuntime.storageKey)) || 'null')`);
}
async function openSettings() {
  await clickRect(await evaluate(`SettingsRuntime.entryRect`));
  assert.equal(await evaluate(`state`), 'settings');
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

  await startCharacter('parry', true, true);
  assert.equal(await evaluate(`TutorialRuntime.snapshot().current.id`), 'auto');
  await shot('01-mobile-auto');
  await clickRect(await evaluate(`TutorialRuntime._rects().skip`));
  assert.ok(await evaluate(`Object.values(TutorialRuntime.progress.common).every(Boolean)`), '真实点击未跳过通用教学');
  assert.ok(Object.values((await savedProgress()).common).every(Boolean), '通用跳过没有写入真实存档');

  await startCharacter('draft', true, true);
  await evaluate(`TutorialRuntime.progress.common.auto = true; TutorialRuntime.progress.common.ownInk = true; render(); true;`);
  assert.equal(await evaluate(`TutorialRuntime.snapshot().current.id`), 'absorb');
  await shot('01b-mobile-absorb-rich');

  await startCharacter('draft', false, true);
  const mobileOption = await evaluate(`TutorialRuntime.snapshot().current`);
  assert.equal(mobileOption.id, 'option');
  assert.ok(mobileOption.text.includes('免费重随'), '无名草稿首次三选一缺少差异说明');
  await shot('02-mobile-draft-option');
  await evaluate(`state = 'play'; render(); true;`);
  await openSettings();
  await shot('03-mobile-settings');
  await clickRect(await evaluate(`SettingsRuntime.layout().tutorial`));
  assert.ok(await evaluate(`Object.values(TutorialRuntime.progress.common).every(value => !value)`), '手机重看没有清空通用记录');
  await clickRect(await evaluate(`SettingsRuntime.layout().close`));
  assert.equal(await evaluate(`TutorialRuntime.snapshot().current.id`), 'auto');

  win.setSize(1280, 800);
  await waitFor(() => evaluate(`isDesktopLayout()`), 'desktop layout');
  await startCharacter('parry', true, true);
  await evaluate(`chargeParry(); render(); true;`);
  const parryTip = await evaluate(`TutorialRuntime.snapshot().current`);
  assert.equal(parryTip.scope, 'role');
  assert.ok(parryTip.text.includes('立即落笔') && parryTip.text.includes('精准弹反'), '回锋差异教学文案错误');
  await shot('04-desktop-parry');
  await clickRect(await evaluate(`TutorialRuntime._rects().skip`));
  assert.ok(await evaluate(`TutorialRuntime.progress.roles.parry.parry`), '桌面真实点击未跳过回锋提示');

  await startCharacter('single', false, true);
  const singleTip = await evaluate(`TutorialRuntime.snapshot().current`);
  assert.equal(singleTip.id, 'option');
  assert.ok(singleTip.text.includes('只有一个落笔'), '一笔到底首次三选一缺少差异说明');
  await shot('05-desktop-single-option');
  await evaluate(`state = 'play'; render(); true;`);
  await openSettings();
  await shot('06-desktop-settings');
  await clickRect(await evaluate(`SettingsRuntime.layout().tutorial`));
  const resetSaved = await savedProgress();
  assert.ok(Object.values(resetSaved.common).every(value => !value), '桌面重看没有写入独立存档');
  await clickRect(await evaluate(`SettingsRuntime.layout().close`));
  assert.equal(await evaluate(`TutorialRuntime.snapshot().current.id`), 'auto');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'TUTORIAL_DESKTOP_OK',
    checks: ['mobile-auto-real-skip', 'mobile-draft-option', 'mobile-settings-reset', 'desktop-parry-real-skip', 'desktop-single-option', 'desktop-settings-reset', 'persistent-storage'],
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
      console.error('Failure state:', await evaluate(`({ state, tutorial: TutorialRuntime.snapshot() })`));
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(screenshots, 'failure.png'), image.toPNG());
    }
  } catch (diagnosticError) { console.error('Diagnostic capture failed:', diagnosticError); }
  app.exit(1);
});
