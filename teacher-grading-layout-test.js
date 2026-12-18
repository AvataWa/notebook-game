'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'teacher-grading-layout');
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
async function shot(name) {
  await sleep(250);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}
async function visibleTexts() {
  return evaluate(`(() => {
    const seen = [], original = ctx.fillText;
    ctx.fillText = function(value, ...args) { seen.push(String(value)); return original.call(this, value, ...args); };
    try { render(); } finally { ctx.fillText = original; }
    return seen;
  })()`);
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  win.setMinimumSize(375, 667);
  win.setSize(500, 900);
  await waitFor(() => evaluate(`W === 375 && H === 667 && !isDesktopLayout()`), 'portrait layout');

  await evaluate(`(() => {
    const m = window.__metaRuntime;
    m.resetAll(); m.beginRun(); state = 'play';
    player.level = 26; kills = 461; gameTime = 203; curStage = 3;
    Object.assign(damageStats, {
      cyclone: 65261, colorSlash: 20096, colorSword: 14944, ink: 13398,
      other: 12626, surgeThunder: 11534, surge: 7970, absorb: 5000
    });
    if (!m.settleRun(false)) throw new Error('无法进入老师判卷页');
    render();
  })()`);
  await waitFor(() => evaluate(`state === 'metaRunSummary'`), 'teacher grading summary');
  const curveCount = await evaluate(`(() => {
    let count = 0; const original = ctx.bezierCurveTo;
    ctx.bezierCurveTo = function(...args) { count++; return original.apply(this, args); };
    try { render(); } finally { ctx.bezierCurveTo = original; }
    return count;
  })()`);
  assert.equal(curveCount, 2, '分数下方应只有两条手写曲线');
  const firstPage = await visibleTexts();
  assert.ok(firstPage.includes('47') && firstPage.includes('47 / -- / --') && firstPage.includes('最佳三局'));
  assert.ok(!firstPage.includes('当前 47 分'), '结算页仍重复显示本局分数');
  await evaluate(`(() => {
    Object.assign(window.__metaRuntime.settlement, { newRank: 1, needsClear: false, nextRankScore: 31 });
    render();
  })()`);
  assert.ok((await visibleTexts()).includes('下次获得 31 分可晋升'), '结算页晋升目标文案不正确');
  assert.ok(firstPage.includes('想象力不错，下次把结局画完整！'));
  assert.ok(firstPage.includes('7. 墨潮') && !firstPage.some(text => text.startsWith('8. ')));
  await shot('01-mobile-teacher-grading');

  await clickLogical(308, 593);
  const secondPage = await visibleTexts();
  assert.ok(secondPage.includes('8. 吸墨／弹反'), '伤害榜下一页不可点击');
  await clickLogical(67, 593);
  assert.ok((await visibleTexts()).includes('1. 连笔蜡笔'), '伤害榜上一页不可点击');

  for (const [x, id] of [[63, 'skills'], [145, 'affixes'], [227, 'equipment'], [320, 'damage']]) {
    await clickLogical(x, 218);
    assert.equal(await evaluate(`window.__metaRuntime.summaryTab`), id, '页签点击失败：' + id);
  }
  for (const [flawless, score, comment, name] of [
    [0, 95, '幻想完整，这页可以贴进优秀作业！', '02-mobile-score-95'],
    [5, 100, '满分！这份涂鸦幻想值得贴上小红花！', '03-mobile-score-100']
  ]) {
    await evaluate(`(() => { const m=window.__metaRuntime; m.resetAll(); m.beginRun(); state='play'; player.level=100;
      m.run.flawlessBosses=${flawless}; m.settleRun(true); render(); })()`);
    const texts = await visibleTexts();
    assert.ok(texts.includes(String(score)) && texts.includes(score + ' / -- / --') && texts.includes(comment), '三席成绩、高分结算或评语错误：' + score);
    await shot(name);
  }
  await clickLogical(187, 634);
  await waitFor(() => evaluate(`state === 'metaHome' && !window.__metaRuntime.settlement`), 'finish grading');
  assert.deepEqual(errors, []);

  console.log(JSON.stringify({
    result: 'TEACHER_GRADING_LAYOUT_OK',
    checks: ['portrait-score-double-underline', 'seven-damage-rows', 'real-mouse-pagination', 'all-tabs', 'score-95-and-100-comments', 'real-mouse-completion'],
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
