'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const output = path.join(__dirname, 'preview-assets');
fs.mkdirSync(output, { recursive: true });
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
  await sleep(350);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(output, name + '.png'), image.toPNG());
}

async function run() {
  await app.whenReady();
  win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, show: true,
    backgroundColor: '#f5f1e6', autoHideMenuBar: true,
    webPreferences: { contextIsolation: false, nodeIntegration: false, sandbox: false }
  });
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  await win.loadFile(path.join(__dirname, 'index.html'), { search: 'monsterPreview=1' });
  await waitFor(() => evaluate(`state === 'monsterPreview' && !!globalThis.NewMonsterPreviewRuntime`), 'monster preview');
  const snapshot = await evaluate('NewMonsterPreviewRuntime.snapshot()');
  assert.equal(snapshot.length, 10);
  for (const item of snapshot) {
    assert.equal(item.mapped, item.type);
    assert.equal(item.finite, true);
    assert.ok(item.r > 0);
  }
  await evaluate(`(() => {
    const original = CreatureGameRuntime.drawEnemyBody;
    globalThis.__previewDrawnIds = [];
    CreatureGameRuntime.drawEnemyBody = function (context, body, color) {
      const drawn = original.call(this, context, body, color);
      if (state === 'monsterPreview') globalThis.__previewDrawnIds.push(body.type);
      return drawn;
    };
  })()`);
  await sleep(250);
  const drawn = await evaluate(`[...new Set(globalThis.__previewDrawnIds)]`);
  assert.deepEqual(drawn.sort(), snapshot.map(item => item.type).sort());
  await shot('new-monsters-ingame');

  win.setContentSize(390, 700);
  await waitFor(() => evaluate('W === 375 && H === 667'), 'mobile preview layout');
  await shot('new-monsters-ingame-mobile');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'NEW_MONSTER_PREVIEW_OK', monsters: snapshot.length,
    formalRendererCalls: drawn.length, consoleErrors: errors.length,
    desktop: path.join(output, 'new-monsters-ingame.png'),
    mobile: path.join(output, 'new-monsters-ingame-mobile.png')
  }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  app.exit(1);
});
