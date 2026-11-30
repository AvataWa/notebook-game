'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation');
const userData = path.join(work, 'user-data');
const legacyUserData = path.join(work, 'legacy-user-data');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(screenshots, { recursive: true });
fs.mkdirSync(legacyUserData, { recursive: true });
fs.writeFileSync(path.join(legacyUserData, 'notebook-save-v1.json'), JSON.stringify({
  version: 1, data: { 'notebook-legacy-probe': 'from-old-version' }
}));
process.env.NOTEBOOK_USER_DATA_DIR = userData;
process.env.NOTEBOOK_LEGACY_USER_DATA_DIR = legacyUserData;
require('./electron-main.js');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
const externalRequests = [];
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
  await waitFor(async () => evaluate(`state === ${JSON.stringify(expected)}`), 'state ' + expected);
}
async function shot(name) {
  await sleep(250);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}
async function clickLogical(x, y, button = 'left') {
  const point = await evaluate(`(() => {
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ${x} * r.width / W, y: r.top + ${y} * r.height / H };
  })()`);
  for (const type of ['mouseDown', 'mouseUp']) {
    win.webContents.sendInputEvent({ type, x: Math.round(point.x), y: Math.round(point.y), button, clickCount: 1 });
    await sleep(40);
  }
  await sleep(160);
}
async function key(key, code = '', virtualKey) {
  const info = { type: 'keyDown', keyCode: key, code: code || key, windowsVirtualKeyCode: virtualKey || key.toUpperCase().charCodeAt(0) };
  win.webContents.sendInputEvent(info);
  await sleep(60);
  win.webContents.sendInputEvent({ ...info, type: 'keyUp' });
  await sleep(120);
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  win.webContents.session.webRequest.onBeforeRequest((details, callback) => {
    if (/^https?:/i.test(details.url)) externalRequests.push(details.url);
    callback({});
  });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await stateIs('metaHome');
  const initial = await evaluate(`({
    desktop: NotebookDesktop.isDesktop,
    version: NotebookDesktop.version,
    width: W, height: H,
    canvasWidth: canvas.width, canvasHeight: canvas.height,
    persistent: NotebookStorage.persistent,
    volume: CombatFeelRuntime.volume
  })`);
  assert.equal(initial.desktop, true);
  assert.equal(initial.version, '0.3.1');
  assert.equal(initial.width, 1280);
  assert.equal(initial.height, 720);
  assert.equal(initial.persistent, true);
  assert.equal(initial.volume, 100);
  assert.equal(await evaluate(`NotebookStorage.getItem('notebook-legacy-probe')`), 'from-old-version');
  assert.equal(JSON.parse(fs.readFileSync(path.join(legacyUserData, 'notebook-save-v1.json'), 'utf8')).data['notebook-legacy-probe'], 'from-old-version');
  await shot('01-home');

  await evaluate(`NotebookStorage.setItem('notebook-desktop-probe', 'one')`);
  await evaluate(`NotebookStorage.setItem('notebook-desktop-probe', 'two')`);
  const saveFile = path.join(userData, 'notebook-save-v1.json');
  const primary = JSON.parse(fs.readFileSync(saveFile, 'utf8'));
  const backup = JSON.parse(fs.readFileSync(saveFile + '.bak', 'utf8'));
  assert.equal(primary.data['notebook-desktop-probe'], 'two');
  assert.equal(backup.data['notebook-desktop-probe'], 'one');

  await clickLogical(244, 315);
  await stateIs('metaCharacterSelect');
  await shot('02-character-select');
  await clickLogical(1059, 565);
  await stateIs('narrativeIntro');
  await shot('02b-narrative-intro');
  const skip = await evaluate('NarrativeRuntime.skipRect()');
  await clickLogical(skip.x + skip.w / 2, skip.y + skip.h / 2);
  await stateIs('play');
  assert.equal(await evaluate('NarrativeRuntime.state.intro'), null);
  assert.ok(await evaluate('player.actives.length > 0'), '角色应携带起手主动技直接开战');
  const startX = await evaluate('player.x');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'D', code: 'KeyD', windowsVirtualKeyCode: 68 });
  await sleep(450);
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'D', code: 'KeyD', windowsVirtualKeyCode: 68 });
  const moved = await evaluate('({ x: player.x, enemies: enemies.length, frameMs: perfStats.frameMs })');
  assert.ok(moved.x > startX + 5, 'D should move the character right');
  await shot('03-gameplay');

  await key('Escape', 'Escape', 27);
  await stateIs('desktopPause');
  await shot('04-pause');
  await clickLogical(640, 344);
  await stateIs('settings');
  const volumeRect = await evaluate('SettingsRuntime.layout().volume');
  await clickLogical(volumeRect.x + volumeRect.w / 2, volumeRect.y + volumeRect.h / 2);
  assert.equal(await evaluate('CombatFeelRuntime.volume'), 25);
  const shakeRect = await evaluate('SettingsRuntime.layout().shake');
  const oldShake = await evaluate('SettingsRuntime.shakeEnabled');
  await clickLogical(shakeRect.x + shakeRect.w / 2, shakeRect.y + shakeRect.h / 2);
  assert.equal(await evaluate('SettingsRuntime.shakeEnabled'), !oldShake);
  await shot('05-settings');
  await evaluate('SettingsRuntime.close()');
  await stateIs('desktopPause');

  await key('F11', 'F11', 122);
  await waitFor(async () => (await win.webContents.executeJavaScript('NotebookDesktop.getInfo()')).fullscreen, 'fullscreen on');
  await key('F11', 'F11', 122);
  await waitFor(async () => !(await win.webContents.executeJavaScript('NotebookDesktop.getInfo()')).fullscreen, 'fullscreen off');

  await clickLogical(640, 472);
  await stateIs('metaHome');
  await clickLogical(881, 566);
  await waitFor(() => evaluate('DesktopRuntime.exitArmed'), 'exit confirmation');
  await shot('06-exit-confirm');
  await key('Escape', 'Escape', 27);
  assert.equal(await evaluate('DesktopRuntime.exitArmed'), false);

  const loaded = onceLoad();
  win.webContents.reload();
  await loaded;
  await stateIs('metaHome');
  assert.equal(await evaluate(`NotebookStorage.getItem('notebook-desktop-probe')`), 'two');
  assert.equal(await evaluate('CombatFeelRuntime.volume'), 25);
  assert.equal(await evaluate('SettingsRuntime.shakeEnabled'), !oldShake);
  const info = await evaluate('NotebookDesktop.getInfo()');
  assert.equal(info.persistent, true);
  assert.ok(fs.existsSync(info.savePath));
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);

  console.log(JSON.stringify({
    result: 'DESKTOP_CANDIDATE_OK',
    checks: ['offline-file-startup', 'atomic-save-and-backup', 'mouse-navigation', 'keyboard-movement',
      'pause-settings', 'volume-and-shake-persistence', 'fullscreen-toggle', 'exit-confirmation', 'renderer-restart-recovery'],
    version: initial.version, layout: `${initial.width}x${initial.height}`,
    moved: moved.x - startX, frameMs: +moved.frameMs.toFixed(2),
    externalRequests: externalRequests.length, consoleErrors: errors.length,
    screenshots
  }, null, 2));
  app.exit(0);
}

function onceLoad() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Reload timeout')), 15000);
    win.webContents.once('did-finish-load', () => { clearTimeout(timer); resolve(); });
  });
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  console.error('External requests:', externalRequests);
  try {
    if (win && !win.isDestroyed()) {
      console.error('Failure state:', await evaluate(`({
        state, intro: NarrativeRuntime.state.intro && {
          index: NarrativeRuntime.state.intro.index,
          reveal: NarrativeRuntime.state.intro.reveal,
          lines: NarrativeRuntime.state.intro.lines.length
        }, skip: NarrativeRuntime.skipRect()
      })`));
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(screenshots, 'failure.png'), image.toPNG());
    }
  } catch (diagnosticError) { console.error('Diagnostic capture failed:', diagnosticError); }
  app.exit(1);
});
