'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'ray-set');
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
  await evaluate('render()');
  await sleep(120);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await waitFor(() => evaluate(`typeof BOSS_SET_COLLECTION !== 'undefined' && !!BOSS_SET_COLLECTION.byId.ray`), 'ray set runtime');

  const inventory = await evaluate(`(() => {
    const m = window.__metaRuntime, set = BOSS_SET_COLLECTION.byId.ray;
    m.resetAll(); BossSetRuntime.selectSet('ray');
    BossSetRuntime.state.tab = 'craft'; BossSetRuntime.state.craftOpen = false;
    state = 'metaInventory'; render();
    return { selected: BossSetRuntime.collectionState.selected, page: BossSetRuntime.collectionState.setPage,
      names: Object.values(set.keys).map(key => ITEM_DEFS[key].name), summary: set.summary.slice() };
  })()`);
  assert.equal(inventory.selected, 'ray');
  assert.equal(inventory.page, 2);
  assert.deepEqual(inventory.names, ['翼缘握笔', '滑翔胶靴', '透明鳐冠', '翼膜护甲', '鳐翼胶芯']);
  await shot('01-ray-set-list');

  await evaluate(`BossSetRuntime.state.craftKey = 'raycrown'; BossSetRuntime.state.craftOpen = true; render()`);
  await shot('02-ray-crown-detail');

  const combat = await evaluate(`(() => {
    const m = window.__metaRuntime, set = BOSS_SET_COLLECTION.byId.ray;
    m.resetAll();
    for (const key of set.all) { m.addInventory({ key, rarity: 3, roll: 100 }); BossSetRuntime.toggleEquip(key); }
    m.beginRun(); state = 'play'; player.xpNext = 999999;
    player.actives = [{ id: 'tornado', lvl: 1, supports: [], t: 0, uc: 1 }];
    spawnEnemy('stick', player.x + 90, player.y); spawnEnemy('stick', player.x + 155, player.y);
    const targets = enemies.slice(-2); for (const e of targets) { e.hp = e.maxhp = 100000; e.r = 16; }
    chargeParry(); chargeParry();
    const charged = BossCollectionRuntime.state('ray').charges;
    const a = player.actives[0], c = skillCalc(a); fireSkill(a, c);
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2;
    state = 'bossVisual'; render();
    return { charged, remaining: BossCollectionRuntime.state('ray').charges,
      shield: player.bossPaperShield, marked: targets.every(e => e.bossSetMarks && e.bossSetMarks.ray > 0),
      slowed: targets.every(e => e.slowT >= 2), hit: targets.every(e => e.hp < e.maxhp),
      lines: BossCollectionRuntime.fx.lines.filter(line => line.color === set.color).length };
  })()`);
  assert.equal(combat.charged, 2);
  assert.equal(combat.remaining, 0);
  assert.ok(combat.shield > 0 && combat.marked && combat.slowed && combat.hit && combat.lines >= 2);
  await shot('03-ray-wing-combat');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'RAY_SET_DESKTOP_OK', inventory, combat, consoleErrors: errors.length, screenshots }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  try {
    if (win && !win.isDestroyed()) {
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(screenshots, 'failure.png'), image.toPNG());
    }
  } catch (_) {}
  app.exit(1);
});
