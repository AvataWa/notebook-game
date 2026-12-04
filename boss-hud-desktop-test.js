'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'boss-hud');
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
async function shot(name) {
  await evaluate('render()'); await sleep(120);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await waitFor(() => evaluate(`!!globalThis.BossHuntRuntime && !!globalThis.DesktopRuntime`), 'desktop runtime');

  const result = await evaluate(`(() => {
    const m = window.__metaRuntime;
    m.resetAll(); m.beginBossTest(1); state = 'play';
    const e = enemies.find(n => n.boss && !n.dead);
    e.x = player.x + 260; e.y = player.y; e.hornHp = 160; e.tailHp = 95;
    const texts = [], rects = [];
    globalThis.__hudProbe = { texts, rects };
    if (!globalThis.__hudProbeInstalled) {
      globalThis.__hudProbeInstalled = true;
      const fillText = ctx.fillText.bind(ctx), fillRect = ctx.fillRect.bind(ctx);
      ctx.fillText = function(text, ...args) { globalThis.__hudProbe.texts.push(String(text)); return fillText(text, ...args); };
      ctx.fillRect = function(...args) { globalThis.__hudProbe.rects.push(args); return fillRect(...args); };
    }
    drawHUD();
    const bx = (W - 500) / 2;
    const paperPanel = rects.some(r => r[0] === bx - 14 && r[1] === 54 && r[2] === 528 && r[3] === 76);
    const hornTrack = rects.some(r => r[0] === bx + 220 && r[1] === 100 && r[2] === 280 && r[3] === 9);
    const hornFill = rects.some(r => r[0] === bx + 221 && r[1] === 101 && Math.abs(r[2] - 139) < 0.001 && r[3] === 7);
    const labels = texts.includes('尖角 160/320 · 击破后倒地 3 秒') && texts.includes('尾棘 95/190 · 击破后暂时封锁齐射');
    const point = BossHuntRuntime.hornPoint(e);
    BossHuntRuntime.onDamage(e, point.x, point.y, 100);
    const realPartDamage = e.hornHp === 80;
    drawHUD();
    const updated = texts.includes('尖角 80/320 · 击破后倒地 3 秒');
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2; render();
    return { paperPanel, hornTrack, hornFill, labels, realPartDamage, updated };
  })()`);
  for (const [key, passed] of Object.entries(result)) assert.ok(passed, key + ' failed');
  await shot('01-hunt-parts');

  const otherBosses = await evaluate(`(() => {
    const m = window.__metaRuntime, out = {};
    m.beginBossTest(2); state = 'play'; drawHUD();
    out.tape = globalThis.__hudProbe.texts.some(t => t.includes('涂改带') && t.includes('射击与封路消耗'));
    m.beginBossTest(3); state = 'play'; drawHUD();
    out.standard = globalThis.__hudProbe.texts.some(t => t.includes('观察站位') || t.includes('前摇'));
    return out;
  })()`);
  assert.ok(otherBosses.tape && otherBosses.standard, 'other boss HUD labels failed');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'BOSS_HUD_DESKTOP_OK', checks: { ...result, ...otherBosses }, consoleErrors: errors.length, screenshots }, null, 2));
  app.exit(0);
}

run().catch(error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  app.exit(1);
});
