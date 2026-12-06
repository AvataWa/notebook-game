'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'settlement-flow');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(screenshots, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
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
async function stateIs(expected) {
  await waitFor(() => evaluate(`state === ${JSON.stringify(expected)}`), 'state ' + expected);
}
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

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await stateIs('metaHome');

  await evaluate(`(() => {
    const m = window.__metaRuntime;
    m.resetAll();
    m.addInventory({ key: 'glove', rarity: 1 });
    if (!m.setInherited('glove', 1)) throw new Error('无法准备局外装备');
    m.beginRun();
    state = 'play';
    m.recordEquipment({ item: 'compass', rarity: 2 });
    if (!m.settleRun(false)) throw new Error('无法进入结算');
    render();
  })()`);
  await stateIs('metaRunSummary');
  const before = await evaluate(`(() => {
    const m = window.__metaRuntime;
    return {
      inventory: m.data.inventory.map(eq => eq.key + ':' + eq.rarity),
      paper: m.data.paper,
      inherited: m.data.inherited.key,
      hasSlots: 'slots' in m.settlement,
      hasFound: 'found' in m.settlement
    };
  })()`);
  assert.deepEqual(before.inventory, ['glove:1']);
  assert.equal(before.paper, 0);
  assert.equal(before.inherited, 'glove');
  assert.equal(before.hasSlots, false);
  assert.equal(before.hasFound, false);

  const texts = await evaluate(`(() => {
    const seen = [], original = ctx.fillText;
    ctx.fillText = function(value, ...args) { seen.push(String(value)); return original.call(this, value, ...args); };
    try { render(); } finally { ctx.fillText = original; }
    return seen;
  })()`);
  assert.ok(texts.includes('收下批改'), '老师判卷页缺少收下批改按钮');
  assert.ok(texts.includes('想象力不错，下次把结局画完整！'), '老师判卷评语缺失');
  assert.ok(!texts.some(value => value.includes('本局表现') || value.includes('认证 ')), '结算首屏仍堆叠分数公式或认证记录');
  assert.ok(!texts.includes('下一步'), '构筑回顾仍显示下一步');
  assert.ok(!texts.some(value => value.includes('装订') || value.includes('回收')), '仍绘制装备装订或回收页');
  await shot('01-run-summary');

  await clickLogical(640, 661);
  await stateIs('metaHome');
  const after = await evaluate(`(() => {
    const m = window.__metaRuntime;
    return {
      settlement: m.settlement,
      inventory: m.data.inventory.map(eq => eq.key + ':' + eq.rarity),
      paper: m.data.paper,
      inherited: m.data.inherited.key,
      repeatFinish: m.finishSettlement()
    };
  })()`);
  assert.equal(after.settlement, null);
  assert.deepEqual(after.inventory, ['glove:1']);
  assert.equal(after.paper, 0);
  assert.equal(after.inherited, 'glove');
  assert.equal(after.repeatFinish, false);
  await shot('02-home');

  await evaluate(`(() => { const m=window.__metaRuntime; m.beginRun(); state='play'; player.level=100;
    m.run.flawlessBosses=5; m.settleRun(true); render(); })()`);
  await stateIs('metaRunSummary');
  const perfectTexts = await evaluate(`(() => {
    const seen = [], original = ctx.fillText;
    ctx.fillText = function(value, ...args) { seen.push(String(value)); return original.call(this, value, ...args); };
    try { render(); } finally { ctx.fillText = original; }
    return seen;
  })()`);
  assert.ok(perfectTexts.includes('100') && perfectTexts.includes('100 / 2 / --') && perfectTexts.includes('最佳三局'), '桌面三席成绩或满分成绩没有正确绘制');
  assert.ok(!perfectTexts.includes('当前 100 分'), '桌面结算仍重复显示本局分数');
  assert.ok(perfectTexts.includes('满分！这份涂鸦幻想值得贴上小红花！'), '桌面满分评语未同步');
  await shot('03-desktop-score-100');
  await clickLogical(640, 661);
  await stateIs('metaHome');

  await evaluate(`window.__metaRuntime.beginRun()`);
  assert.equal(await evaluate(`player.equip.hands.key`), 'glove');
  assert.equal(await evaluate(`player.equip.hands.rarity`), 1);
  assert.deepEqual(errors, []);

  console.log(JSON.stringify({
    result: 'SETTLEMENT_FLOW_DESKTOP_OK',
    checks: ['run-summary-button', 'real-mouse-completion', 'direct-meta-home', 'no-binding-or-salvage', 'desktop-score-100-comment', 'outside-equipment-preserved'],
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
