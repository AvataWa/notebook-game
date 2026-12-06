'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const work = path.join(__dirname, '.desktop-engraving-test');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(screenshots, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
require('./electron-main.js');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
let win;
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await fn()) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error('Timeout: ' + label);
}
async function evaluate(script) { return win.webContents.executeJavaScript(script, true); }
async function shot(name) {
  await sleep(350);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}
async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'load');
  await waitFor(async () => evaluate(`state === 'metaHome'`), 'home');
  await evaluate(`resetGame(); state='play'; enemies=[]; player.x=0; player.y=0;
    window.__deskEngravingUpdate=update;
    update=()=>{ camX=player.x-VIEW_W/2; camY=player.y-VIEW_H/2; }; true;`);
  await waitFor(async () => evaluate(`DeskEngravingRuntime.ready() && DeskEngravingRuntime.snapshot().drawCount > 0 && !TerrainRuntime._cacheInfo().dirty`), 'engraving image and terrain cache');
  await shot('01-paper-and-holes');
  const central = await evaluate(`({ engraving: DeskEngravingRuntime.snapshot(), terrain: TerrainRuntime._cacheInfo(), frameMs: perfStats.frameMs })`);
  assert.equal(central.engraving.ready, true);
  assert.ok(central.engraving.drawCount > 0);
  await evaluate(`player.x=600; player.y=260;`);
  await sleep(300);
  await shot('02-outside-paper');
  const outside = await evaluate(`({ engraving: DeskEngravingRuntime.snapshot(), frameMs: perfStats.frameMs })`);
  assert.ok(outside.engraving.drawCount > central.engraving.drawCount);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'DESK_ENGRAVING_OK', consoleErrors: errors.length,
    drawCount: outside.engraving.drawCount, frameMs: outside.frameMs, screenshots }, null, 2));
  app.exit(0);
}
run().catch(error => { console.error(error && error.stack || error); console.error('Console errors:', errors); app.exit(1); });
