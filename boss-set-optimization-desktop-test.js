'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'set-optimization');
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
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await waitFor(() => evaluate(`typeof BOSS_SET_COLLECTION !== 'undefined' && !!BOSS_SET_COLLECTION.byId.author`), 'set runtime');

  await evaluate(`(() => {
    const m = window.__metaRuntime; m.resetAll(); BossSetRuntime.selectSet('author');
    BossSetRuntime.state.tab = 'craft'; BossSetRuntime.state.craftKey = 'authorcrown';
    BossSetRuntime.state.craftOpen = true; state = 'metaInventory'; render();
  })()`);
  await shot('01-author-scaled-summary');

  const results = await evaluate(`(() => {
    const m = window.__metaRuntime, R = BossCollectionRuntime, C = BOSS_SET_COLLECTION, out = {};
    function wear(id) {
      m.resetAll(); const set = C.byId[id];
      for (const key of set.all) { m.addInventory({ key, rarity: 3, roll: 100 }); BossSetRuntime.toggleEquip(key); }
      m.beginRun(); state = 'play'; player.xpNext = 999999;
      player.actives = [{ id: 'tornado', lvl: 1, supports: [], t: 0, uc: 1 }];
      return set;
    }
    function enemy(dx = 90, dy = 0) {
      spawnEnemy('stick', player.x + dx, player.y + dy); const e = enemies[enemies.length - 1];
      e.hp = e.maxhp = 1000000; e.r = 16; return e;
    }
    function cast(id = 'tornado') {
      let a = player.actives.find(x => x.id === id);
      if (!a) { a = { id, lvl: 1, supports: [], t: 0, uc: 1 }; player.actives.push(a); }
      const c = skillCalc(a); fireSkill(a, c); return c;
    }
    function casts(n, ids = ['tornado']) { for (let i = 0; i < n; i++) cast(ids[i % ids.length]); }

    wear('correction'); const correctionTarget = enemy(); casts(4); const correctionBefore = correctionTarget.hp;
    correctionTarget.x += 170; correctionTarget.y += 170; R.updateFx(2.1);
    out.correction = correctionTarget.hp < correctionBefore;
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2; render();

    wear('knights'); enemy(120); casts(4); const oldShadow = R.state('knights').shadow; casts(4);
    out.knights = R.state('knights').shadow !== oldShadow && R.fx.lines.some(l => l.color === C.byId.knights.color);

    wear('element'); const elementTarget = enemy(60); R.hooks.element.onSurge(200, true);
    out.element = R.fx.zones.filter(z => z.id === 'element').length === 1 && elementTarget.hp < elementTarget.maxhp;

    wear('eraser'); player.diving = true; R.hooks.eraser.update(4, player.x - 10, player.y);
    out.eraser = R.state('eraser').friction === 72;

    wear('abyss'); const abyssTarget = enemy(); casts(5); R.updateFx(.1);
    out.abyss = R.state('abyss').charge === 0 && !!(abyssTarget.bossSetMarks && abyssTarget.bossSetMarks.abyss > 0);

    wear('author'); const authorTarget = enemy(); player.actives = []; casts(4);
    const soloReady = R.state('author').pageReady && R.state('author').pagePower === .45; cast();
    out.author = soloReady && !R.state('author').pageReady && !!(authorTarget.bossSetMarks && authorTarget.bossSetMarks.author > 0);

    wear('turtle'); const turtleTarget = enemy(); R.state('turtle').shell = 3; cast();
    out.turtle = R.state('turtle').shell === 2 && !!(turtleTarget.bossSetMarks && turtleTarget.bossSetMarks.turtle > 0);

    wear('flower'); const flowerTarget = enemy(); casts(5); const flowerBefore = flowerTarget.hp;
    flowerTarget.x += 160; flowerTarget.y += 160; R.updateFx(1.3);
    out.flower = flowerTarget.hp < flowerBefore;

    wear('rhino'); const rhino = R.state('rhino');
    for (let i = 0; i < 3; i++) { const x = player.x; player.x += 110; R.hooks.rhino.update(.2, x, player.y); }
    const oldY = player.y; player.y += 10; R.hooks.rhino.update(.1, player.x, oldY);
    out.rhino = rhino.charge === 2 && rhino.travel > 0;

    wear('blind'); const blindTarget = enemy(400, 120); player.diving = true;
    for (let i = 0; i < 4; i++) { const x = player.x; player.x += 35; R.hooks.blind.update(.1, x, player.y); }
    player.diving = false; R.hooks.blind.onDiveExit(); R.updateFx(2);
    out.blind = blindTarget.hp < blindTarget.maxhp && !!(blindTarget.bossSetMarks && blindTarget.bossSetMarks.blind > 0);
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2; render();
    return out;
  })()`);
  await shot('02-blind-converge-combat');

  for (const [id, passed] of Object.entries(results)) assert.ok(passed, id + ' desktop trigger failed');
  await evaluate(`(() => {
    const m = window.__metaRuntime, R = BossCollectionRuntime, set = BOSS_SET_COLLECTION.byId.correction;
    m.resetAll(); for (const key of set.all) { m.addInventory({ key, rarity: 3, roll: 100 }); BossSetRuntime.toggleEquip(key); }
    m.beginRun(); state = 'play'; player.actives = [{ id: 'tornado', lvl: 1, supports: [], t: 0, uc: 1 }];
    spawnEnemy('stick', player.x + 90, player.y); const target = enemies[enemies.length - 1]; target.hp = target.maxhp = 1000000;
    for (let i = 0; i < 4; i++) { const a = player.actives[0], c = skillCalc(a); fireSkill(a, c); }
    target.x += 170; target.y += 170; R.updateFx(2.1);
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2; render();
  })()`);
  await shot('03-correction-tracked-combat');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'BOSS_SET_OPTIMIZATION_DESKTOP_OK', triggers: results, consoleErrors: errors.length, screenshots }, null, 2));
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
