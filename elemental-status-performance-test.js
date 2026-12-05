'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-validation', 'elemental-status-performance');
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
  await evaluate(`camX = -VIEW_W / 2; camY = -VIEW_H / 2; render();`);
  await sleep(80);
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

const expectedStatuses = {
  none: [], phys: ['break', 'pressure'], fire: ['burn'], frost: ['frost'], frozen: ['frozen'],
  thunder: ['static', 'streak'], mixed: ['break', 'burn', 'frozen', 'pressure', 'static', 'streak']
};

async function measure(kind) {
  return evaluate(`(() => {
    window.__applyStatusCase(${JSON.stringify(kind)});
    enemySpriteCache.clear(); spiderFarSpriteCache.clear();
    const combatSnapshot = () => JSON.stringify(enemies.map(e => [
      e.id, e.hp, e.x, e.y, e.dedupPressureN, e.dedupPressureT, e.dedupBreakN, e.dedupBreakT,
      e.elBurns, e.elFrostN, e.elFrostT, e.stunT
    ]));
    const beforeCombat = combatSnapshot();
    for (let i = 0; i < 8; i++) render();
    const samples = [];
    let cacheHits = 0;
    for (let i = 0; i < 30; i++) {
      perfStats.cacheHits = 0;
      const started = performance.now();
      render();
      samples.push(performance.now() - started);
      cacheHits += perfStats.cacheHits;
    }
    const sorted = samples.slice().sort((a, b) => a - b);
    return {
      statusIds: ElementalStatusFxRuntime.statuses(enemies[0]).map(s => s.id).sort(),
      averageMs: samples.reduce((a, b) => a + b, 0) / samples.length,
      medianMs: sorted[Math.floor(sorted.length / 2)],
      p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      maxMs: sorted[sorted.length - 1],
      cacheHitsPerFrame: cacheHits / samples.length,
      battleStateUnchanged: beforeCombat === combatSnapshot()
    };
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
    if (window.__metaRuntime) { window.__metaRuntime.resetAll(); window.__metaRuntime.beginRun(); }
    else resetGame();
    state = 'play'; gameTime = 30; curStage = 1;
    requestAnimationFrame = () => 0; update = function() {};
    player.level = 61; player.xpNext = 999999; player.hp = player.maxhp = 99999;
    player.x = player.y = -10000;
    camX = -VIEW_W / 2; camY = -VIEW_H / 2;
    spawnAcc = -9999; nextHordeT = 9999;
    setRenderQuality(1);
    window.__clearStatusRecords = () => {
      for (const kind of ['thunderStreak', 'thunderStatic']) {
        const records = AffixDedupRuntime.state[kind];
        for (const key in records) delete records[key];
      }
    };
    window.__setEnemyStatus = (e, kind) => {
      e.dedupPressureT = e.dedupBreakT = e.dedupPressureN = e.dedupBreakN = 0;
      e.elBurns = []; e.elFrostT = e.elFrostN = 0; e.stunT = 0;
      if (kind === 'phys' || kind === 'mixed') {
        e.dedupPressureT = e.dedupBreakT = 3; e.dedupPressureN = 2; e.dedupBreakN = 1;
      }
      if (kind === 'fire' || kind === 'mixed') {
        e.elBurns = [0, 1, 2].map(i => ({ skill: 'volcanic' + i, t: 2.5, dps: 2, hit: 100 }));
      }
      if (kind === 'frost' || kind === 'frozen' || kind === 'mixed') {
        e.elFrostT = 2; e.elFrostN = 3; e.stunT = kind === 'frost' ? 0 : 0.4;
      }
    };
    window.__applyStatusCase = kind => {
      window.__clearStatusRecords();
      for (const e of enemies) window.__setEnemyStatus(e, kind);
      if (kind === 'thunder' || kind === 'mixed') {
        const ids = new Set(enemies.map(e => e.id));
        for (const id of [901, 902, 903]) ids.add(id);
        AffixDedupRuntime.state.thunderStreak.arc = { t: gameTime, ids };
        AffixDedupRuntime.state.thunderStatic.arc = { t: gameTime, ids: new Set(ids) };
      }
    };
  })()`);
  await sleep(120);

  const gallery = await evaluate(`(() => {
    enemies = []; window.__clearStatusRecords();
    const kinds = ['phys', 'fire', 'frost', 'frozen', 'thunder', 'mixed'];
    const thunderIds = new Set();
    for (let i = 0; i < kinds.length; i++) {
      spawnEnemy('stick', -145 + (i % 3) * 145, -180 + Math.floor(i / 3) * 200);
      const e = enemies[enemies.length - 1];
      e.walk = 0; e.r = 26; e.sp = e.dmg = 0;
      e.flash = e.squash = e.ink = e.dotT = e.shotWindup = e.swingT = 0;
      window.__setEnemyStatus(e, kinds[i]);
      if (kinds[i] === 'thunder' || kinds[i] === 'mixed') thunderIds.add(e.id);
    }
    for (const id of [901, 902, 903]) thunderIds.add(id);
    AffixDedupRuntime.state.thunderStreak.arc = { t: gameTime, ids: thunderIds };
    AffixDedupRuntime.state.thunderStatic.arc = { t: gameTime, ids: new Set(thunderIds) };
    return enemies.map(e => ElementalStatusFxRuntime.statuses(e).map(s => s.id).sort());
  })()`);
  assert.deepEqual(gallery, Object.keys(expectedStatuses).slice(1).map(key => expectedStatuses[key]), '单属性与共存状态识别错误');
  await shot('01-mobile-all-statuses');
  const galleryTexts = await visibleTexts();
  for (const label of ['硬压 2', '破纸 1', '燃烧 3', '寒霜 3', '冻结 3', '过压 3', '静电 4']) {
    assert.ok(galleryTexts.includes(label), '画面缺少状态文字：' + label + '；实际：' + JSON.stringify(galleryTexts));
  }

  await evaluate(`(() => {
    enemies = []; spawnEnemy('stick', 0, 0);
    const e = enemies[0]; e.boss = true; e.name = '异常测试 Boss'; e.huntBoss = false;
    e.hp = e.maxhp = 9999; e.r = 42; e.walk = 0; e.sp = e.dmg = 0;
    e.flash = e.squash = e.ink = e.dotT = e.shotWindup = e.swingT = 0;
    window.__applyStatusCase('mixed');
  })()`);
  const mobileBossTexts = await visibleTexts();
  for (const label of ['硬压 2', '破纸 1', '燃烧 3', '寒霜 3', '过压 3', '静电 4']) {
    assert.ok(mobileBossTexts.includes(label), '手机 Boss 顶栏缺少：' + label);
  }
  await shot('02-mobile-boss-statuses');

  win.setSize(1440, 900);
  await waitFor(() => evaluate(`W === 1280 && H === 720 && isDesktopLayout() && DesktopRuntime.active`), 'desktop layout');
  await sleep(300);
  const desktopBossTexts = await visibleTexts();
  for (const label of ['硬压 2', '破纸 1', '燃烧 3', '寒霜 3', '过压 3', '静电 4']) {
    assert.ok(desktopBossTexts.includes(label), '桌面 Boss 顶栏缺少：' + label);
  }
  await shot('03-desktop-boss-statuses');

  win.setSize(500, 900);
  await waitFor(() => evaluate(`W === 375 && H === 667 && !isDesktopLayout()`), 'portrait benchmark layout');
  const setup = await evaluate(`(() => {
    enemies = []; window.__clearStatusRecords(); setRenderQuality(1); player.level = 181;
    for (let i = 0; i < 80; i++) {
      const col = i % 10, row = Math.floor(i / 10);
      spawnEnemy('stick', -207 + col * 46, -350 + row * 96);
      const e = enemies[enemies.length - 1];
      e.walk = 0; e.flash = e.squash = e.ink = e.dotT = e.shotWindup = e.swingT = 0;
      e.sp = e.dmg = 0;
    }
    camX = -VIEW_W / 2; camY = -VIEW_H / 2;
    return { enemies: enemies.length, quality: renderQuality, view: [VIEW_W, VIEW_H] };
  })()`);
  assert.equal(setup.enemies, 80, '高压场景必须包含 80 只怪');
  const results = {};
  for (const kind of Object.keys(expectedStatuses)) {
    const result = await measure(kind);
    assert.deepEqual(result.statusIds, expectedStatuses[kind], kind + ' 状态识别错误');
    assert.ok(result.cacheHitsPerFrame >= 80, kind + ' 怪群没有复用共享缓存');
    assert.ok(result.battleStateUnchanged, kind + ' 绘制修改了战斗状态');
    results[kind] = result;
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'ELEMENTAL_STATUS_ALL_VISUALS_OK', setup, results,
    consoleErrors: errors.length, screenshots
  }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  app.exit(1);
});
